"""ChannelGuard: external partner conflict prevention.

Duplicate detection (deterministic, explainable; no model):
  similarity = 0.5 x customer-name match (rapidfuzz token-set ratio on normalised names)
             + 0.2 x location (same pincode 1.0, same city 0.6)
             + 0.2 x requirement overlap (Jaccard of product categories)
             + 0.1 x value proximity (smaller / larger estimated value)
  The same end-customer GSTIN on both registrations lifts similarity to at least 0.95.
  At or above the ``channel.duplicate_threshold`` rule the new registration goes to ``conflict`` and a conflict
  record lists every reason with its score.

Decisions are human: a reviewer approves or rejects a registration, and resolves a conflict as award_new,
award_existing, allow_both or reject_both, always with a note. The evidence shown (who registered first, each
partner's history in the requested categories, tier, value) informs the decision; the timestamp alone never decides.
Approval sets deal protection for ``channel.protection_days`` and creates a routed opportunity.
"""

from __future__ import annotations

import re
from datetime import timedelta
from typing import Any

from fastapi import HTTPException
from rapidfuzz import fuzz
from sqlmodel import Session, select

from app.data import catalog as C
from app.models import Account, OppKind, ProjectRegistration, RegistrationConflict, Transaction
from app.services import events, ops, rules
from app.state import state

ACTIVE = ("pending_review", "conflict", "approved")
STOP = re.compile(r"\b(pvt|private|ltd|limited|llp|the|school|college|hospital|inc|co)\b\.?")


def _norm(name: str) -> str:
    return re.sub(r"\s+", " ", STOP.sub(" ", re.sub(r"[^a-z0-9 ]", " ", name.lower()))).strip()


def similarity(a: ProjectRegistration, b: ProjectRegistration) -> tuple[float, list[dict[str, Any]]]:
    name = fuzz.token_set_ratio(_norm(a.end_customer), _norm(b.end_customer)) / 100
    loc = 1.0 if a.pincode and a.pincode == b.pincode else 0.6 if a.city.strip().lower() == b.city.strip().lower() else 0.0
    ca, cb = set(a.categories), set(b.categories)
    cats = len(ca & cb) / len(ca | cb) if ca | cb else 0.0
    val = min(a.est_value, b.est_value) / max(a.est_value, b.est_value) if max(a.est_value, b.est_value) > 0 else 0.0
    score = 0.5 * name + 0.2 * loc + 0.2 * cats + 0.1 * val
    reasons = [{"signal": "customer name", "score": round(name, 2), "weight": 0.5,
                "detail": f"“{a.end_customer}” vs “{b.end_customer}”"},
               {"signal": "location", "score": loc, "weight": 0.2, "detail": f"{a.city} {a.pincode or ''} vs {b.city} {b.pincode or ''}"},
               {"signal": "requirements", "score": round(cats, 2), "weight": 0.2,
                "detail": f"shared: {', '.join(sorted(ca & cb)) or 'none'}"},
               {"signal": "value", "score": round(val, 2), "weight": 0.1, "detail": f"₹{a.est_value:,.0f} vs ₹{b.est_value:,.0f}"}]
    if a.end_customer_gstin and a.end_customer_gstin == b.end_customer_gstin:
        score = max(score, 0.95)
        reasons.insert(0, {"signal": "end-customer GSTIN", "score": 1.0, "weight": None, "detail": "identical GSTIN"})
    return round(score, 3), reasons


def register(s: Session, partner_id: int, data: dict[str, Any], actor: str, role: str,
             synthetic: bool = False) -> ProjectRegistration:
    if data.get("solution_id"):
        sol = next((x for x in C.SOLUTIONS if x["id"] == data["solution_id"]), None)
        if not sol:
            raise HTTPException(404, "unknown solution")
        data["categories"] = data.get("categories") or [c["category"] for c in sol["components"] if c["required"]]
    bad = [c for c in data.get("categories", []) if c not in C.CATEGORIES]
    if bad:
        raise HTTPException(422, f"unknown categories: {', '.join(bad)}")
    if data["expected_close"] <= state.now.date():
        raise HTTPException(422, "expected close must be in the future")
    reg = ProjectRegistration(partner_account_id=partner_id, **data, source="synthetic_demo" if synthetic else "manual",
                              is_synthetic=synthetic, created_at=state.now, created_by=actor)
    s.add(reg)
    s.flush()
    threshold = float(rules.get("channel.duplicate_threshold"))
    found = []
    for other in s.exec(select(ProjectRegistration).where(ProjectRegistration.status.in_(ACTIVE),
                                                         ProjectRegistration.id != reg.id)).all():
        if other.partner_account_id == partner_id:
            continue  # the same partner re-registering is a duplicate entry, not a channel conflict
        if other.status == "approved" and other.protected_until and other.protected_until < state.now.date():
            continue  # protection lapsed
        sc, reasons = similarity(reg, other)
        if sc >= threshold:
            found.append((sc, reasons, other))
    if found:
        reg.status = "conflict"
        for sc, reasons, other in found:
            s.add(RegistrationConflict(registration_id=reg.id, other_registration_id=other.id, similarity=sc, reasons=reasons,
                                       source=reg.source, is_synthetic=synthetic, created_at=state.now, created_by="ChannelGuard"))
    events.record(s, "project_registration", reg.id, actor, role, "registered",
                  after={"status": reg.status, "conflicts": [o.id for _, _, o in found]})
    s.commit()
    s.refresh(reg)
    return reg


def _approve(s: Session, reg: ProjectRegistration, actor: str, role: str, note: str, protect: bool) -> None:
    reg.status = "approved"
    reg.protected_until = state.now.date() + timedelta(days=int(rules.get("channel.protection_days"))) if protect else None
    reg.reviewed_by, reg.reviewed_at, reg.decision_note, reg.updated_at = f"{actor} ({role})", state.now, note, state.now
    acc = s.get(Account, reg.partner_account_id)
    cats = reg.categories or []
    margin = (sum(C.CATEGORIES[c]["margin"] for c in cats) / len(cats)) if cats else 0.1
    o = ops.create_routed_opportunity(
        s, acc, title=f"Registered project: {reg.end_customer} ({reg.city}) — {acc.name}",
        kind=OppKind.SOLUTION if reg.solution_id else OppKind.CROSS_SELL, categories=cats or ["structured_cabling"],
        est_value=reg.est_value, est_margin=reg.est_value * margin, probability=0.4,
        why=[f"Partner registered the project for {reg.end_customer}, expected close {reg.expected_close}",
             f"Deal protection {'until ' + str(reg.protected_until) if reg.protected_until else 'not exclusive'}",
             f"Approved by {actor}: {note}"],
        actor=actor, origin="ChannelGuard", extra={"registration_id": reg.id})
    reg.opportunity_id = o.id


def decide(s: Session, rid: int, decision: str, actor: str, role: str, note: str) -> ProjectRegistration:
    reg = s.get(ProjectRegistration, rid)
    if not reg:
        raise HTTPException(404, "registration not found")
    if reg.status == "conflict":
        raise HTTPException(409, "resolve the open conflict for this registration first")
    if reg.status != "pending_review":
        raise HTTPException(409, f"registration is already {reg.status}")
    before = {"status": reg.status}
    if decision == "approve":
        _approve(s, reg, actor, role, note, protect=True)
    else:
        reg.status, reg.reviewed_by, reg.reviewed_at, reg.decision_note = "rejected", f"{actor} ({role})", state.now, note
    s.add(reg)
    events.record(s, "project_registration", reg.id, actor, role, reg.status, before=before,
                  after={"status": reg.status, "protected_until": str(reg.protected_until) if reg.protected_until else None},
                  note=note)
    s.commit()
    s.refresh(reg)
    return reg


def evidence(s: Session, reg: ProjectRegistration) -> dict[str, Any]:
    """What a reviewer sees about one side of a conflict."""
    acc = s.get(Account, reg.partner_account_id)
    bought = {t for t in s.exec(select(Transaction.category).where(Transaction.account_id == acc.id)).all()}
    return {"registration_id": reg.id, "partner_id": acc.id, "partner": acc.name, "tier": acc.tier, "city": acc.city,
            "registered_at": reg.created_at, "end_customer": reg.end_customer, "est_value": reg.est_value,
            "expected_close": reg.expected_close, "status": reg.status,
            "category_history": sorted(set(reg.categories) & bought),
            "category_coverage": round(len(set(reg.categories) & bought) / max(1, len(reg.categories)), 2),
            "description": reg.description}


def resolve(s: Session, cid: int, resolution: str, actor: str, role: str, note: str) -> RegistrationConflict:
    c = s.get(RegistrationConflict, cid)
    if not c:
        raise HTTPException(404, "conflict not found")
    if c.status != "open":
        raise HTTPException(409, "conflict already resolved")
    new, old = s.get(ProjectRegistration, c.registration_id), s.get(ProjectRegistration, c.other_registration_id)
    if resolution == "award_new":
        if old.status == "approved":
            old.status, old.protected_until = "rejected", None
        old.decision_note = f"Conflict #{c.id}: awarded to the other registration. {note}"
        if old.status != "rejected":
            old.status = "rejected"
        _approve(s, new, actor, role, note, protect=True)
    elif resolution == "award_existing":
        new.status, new.decision_note = "rejected", f"Conflict #{c.id}: awarded to the earlier registration. {note}"
        if old.status != "approved":
            _approve(s, old, actor, role, note, protect=True)
    elif resolution == "allow_both":
        _approve(s, new, actor, role, note, protect=False)  # neither gets exclusivity
        if old.status != "approved":
            _approve(s, old, actor, role, note, protect=False)
        else:
            old.protected_until = None
    else:  # reject_both
        new.status = old.status = "rejected"
        new.decision_note = old.decision_note = f"Conflict #{c.id}: both rejected. {note}"
    for r in (new, old):
        r.reviewed_by, r.reviewed_at, r.updated_at = f"{actor} ({role})", state.now, state.now
        s.add(r)
    c.status, c.resolution, c.decided_by, c.decided_at, c.note = "resolved", resolution, f"{actor} ({role})", state.now, note
    s.add(c)
    events.record(s, "registration_conflict", c.id, actor, role, "resolved",
                  after={"resolution": resolution, "new": new.status, "existing": old.status}, note=note)
    s.commit()
    s.refresh(c)
    return c


DEMO = [  # labelled synthetic registrations so the review screen has something to show
    {"end_customer": "St. Xavier's High School", "city": "Pune", "pincode": "411001", "solution_id": "smart_classroom",
     "est_value": 2400000, "days": 40, "description": "40 classrooms, interactive panels and cabling"},
    {"end_customer": "St Xaviers High School Pvt Ltd", "city": "Pune", "pincode": "411001", "solution_id": "smart_classroom",
     "est_value": 2150000, "days": 35, "description": "Smart classrooms for the senior wing"},
    {"end_customer": "Apollo Clinic Andheri", "city": "Mumbai", "pincode": "400053", "solution_id": "healthy_workplace",
     "est_value": 650000, "days": 25, "description": "Air purifiers and AQI screens for 3 floors"},
]


def ensure_demo(s: Session) -> int:
    if s.exec(select(ProjectRegistration)).first():
        return 0
    sis = s.exec(select(Account).where(Account.account_type == "system_integrator").order_by(Account.id)).all()
    if len(sis) < 3:
        return 0
    for d, partner in zip(DEMO, sis[:3], strict=False):
        data = {k: d[k] for k in ("end_customer", "city", "pincode", "solution_id", "est_value", "description")}
        data["expected_close"] = state.now.date() + timedelta(days=d["days"])
        register(s, partner.id, data, "demo seed", "system", synthetic=True)
    return len(DEMO)
