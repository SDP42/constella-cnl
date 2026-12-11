"""ServicePulse: after-sales and service revenue from the installed base.

* Warranty end: the recorded ``InstalledAsset.warranty_end`` if present, else an ESTIMATE = install date + the
  standard warranty term rule. Every row says which (``warranty_basis``: recorded | estimated).
* AMC candidates: per partner and product category that has a service plan (``catalog.ANNUITY_FOR``), units whose
  warranty ends inside the alert window (either side of today) and no service-plan purchase in the last 12 months.
  Annual value = units x plan price x 12 / plan period (same formula as the Solution Composer annuity lines).
* Replacement candidates: units older than the replacement-age rule. Value = units x category list price.
* Tickets are recorded, never invented. Open tickets older than the overdue rule are flagged as unresolved and raise
  the priority of that partner's candidates.
Probabilities for these offers are an assumption (business rule ``service.amc_probability``), not a model output.
"""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from sqlmodel import Session, select

from app.data import catalog as C
from app.models import OPEN_STATUSES, Account, InstalledAsset, OppKind, Opportunity, ServiceTicket, Transaction
from app.services import rules
from app.state import state

RECURRING_CATS = set(C.ANNUITY_FOR.values())


def _add_months(d: date, months: int) -> date:
    y, m = divmod(d.month - 1 + months, 12)
    day = min(d.day, 28)
    return date(d.year + y, m + 1, day)


def warranty(a: InstalledAsset) -> tuple[date, str]:
    if a.warranty_end:
        return a.warranty_end, "recorded"
    return _add_months(a.installed_on, int(rules.get("service.standard_warranty_months"))), "estimated"


def _assets(s: Session, account_ids: set[int] | None) -> list[dict[str, Any]]:
    """Installed units in categories that have a service plan, with effective warranty end and its basis.
    Plain dicts, not a DataFrame: candidates group ~thousands of rows into ~thousands of small groups, where pandas'
    per-group overhead dominated (16-18 s at Render's 0.1 CPU)."""
    ia = InstalledAsset
    q = (select(ia.id, ia.account_id, ia.category, ia.installed_on, ia.qty, ia.warranty_end)
         .where(ia.category.in_(list(C.ANNUITY_FOR))))
    if account_ids is not None:
        q = q.where(ia.account_id.in_(list(account_ids)))
    months = int(rules.get("service.standard_warranty_months"))
    return [{"id": i, "account_id": aid, "category": cat, "installed_on": inst, "qty": qty,
             "warranty_end_eff": w_end or _add_months(inst, months), "warranty_basis": "recorded" if w_end else "estimated"}
            for i, aid, cat, inst, qty, w_end in s.exec(q).all()]


def _covered(s: Session, account_ids: set[int] | None) -> set[tuple[int, str]]:
    """(account, plan category) pairs with a service-plan purchase in the last 12 months."""
    since = state.now.date() - timedelta(days=365)
    q = select(Transaction.account_id, Transaction.category).where(Transaction.category.in_(list(RECURRING_CATS)),
                                                                   Transaction.tx_date > since).distinct()
    if account_ids is not None:
        q = q.where(Transaction.account_id.in_(list(account_ids)))
    return set(s.exec(q).all())


def _open_tickets(s: Session, account_ids: set[int] | None) -> list[tuple[int, Any]]:
    """(asset_id, opened_at) for every open ticket."""
    q = select(ServiceTicket.asset_id, ServiceTicket.opened_at).where(ServiceTicket.status != "resolved")
    if account_ids is not None:
        q = q.where(ServiceTicket.account_id.in_(list(account_ids)))
    return list(s.exec(q).all())


def candidates(s: Session, account_ids: set[int] | None = None, kind: str | None = None) -> list[dict[str, Any]]:
    today = state.now.date()
    window = int(rules.get("service.warranty_alert_days"))
    age_years = int(rules.get("service.replacement_age_years"))
    prob = float(rules.get("service.amc_probability"))
    overdue_cut = today - timedelta(days=int(rules.get("service.ticket_overdue_days")))
    std_months = int(rules.get("service.standard_warranty_months"))
    assets = _assets(s, account_ids)
    if not assets:
        return []
    covered = _covered(s, account_ids)
    tickets: dict[int, list[date]] = {}
    for asset_id, opened in _open_tickets(s, account_ids):
        tickets.setdefault(asset_id, []).append(opened.date())
    names = {a.id: (a.name, a.city, a.region) for a in s.exec(select(Account)).all()}
    open_opps = {(o.account_id, o.explanation.get("service_key"))
                 for o in s.exec(select(Opportunity).where(Opportunity.status.in_([x.value for x in OPEN_STATUSES]))).all()
                 if o.explanation.get("origin") == "ServicePulse"}
    groups: dict[tuple[int, str], list[dict[str, Any]]] = {}
    for a in assets:
        groups.setdefault((a["account_id"], a["category"]), []).append(a)
    lo, hi = today - timedelta(days=window), today + timedelta(days=window)
    old_cut = today - timedelta(days=age_years * 365)
    out: list[dict[str, Any]] = []
    for (aid, cat), g in groups.items():
        plan = C.ANNUITY_FOR[cat]
        pspec, cspec = C.CATEGORIES[plan], C.CATEGORIES[cat]
        opened = [d for a in g for d in tickets.get(a["id"], [])]
        n_open, n_overdue = len(opened), sum(1 for d in opened if d < overdue_cut)
        name, city, region = names.get(aid, ("", "", ""))
        base = {"account_id": aid, "account": name, "city": city, "region": region, "category": cat,
                "category_label": cspec["label"], "open_tickets": n_open, "overdue_tickets": n_overdue}
        # AMC: warranty ending (or just ended) inside the window, and no plan bought in 12 months
        exp = [a for a in g if lo <= a["warranty_end_eff"] <= hi]
        if kind in (None, "amc") and exp and (aid, plan) not in covered:
            units = sum(a["qty"] for a in exp)
            annual = units * pspec["price"] * 12 / pspec["recurring"]
            key = f"amc:{cat}"
            w_lo, w_hi = min(a["warranty_end_eff"] for a in exp), max(a["warranty_end_eff"] for a in exp)
            reasons = [f"{units} unit(s) of {cspec['label']} have warranty ending between {w_lo} and {w_hi}",
                       f"No {pspec['label']} bought in the last 12 months"]
            basis = "recorded" if all(a["warranty_basis"] == "recorded" for a in exp) else "estimated"
            if basis == "estimated":
                reasons.append(f"Warranty dates are ESTIMATED from the standard {std_months}"
                               "-month term (no recorded warranty date)")
            if n_open:
                reasons.append(f"{n_open} open service ticket(s) on this equipment ({n_overdue} overdue)")
            out.append({**base, "kind": "amc", "key": key, "plan": plan, "plan_label": pspec["label"], "units": units,
                        "annual_value": round(annual), "margin_pct": pspec["margin"], "probability": prob,
                        "expected_gp": round(annual * pspec["margin"] * prob), "warranty_basis": basis,
                        "window": [str(w_lo), str(w_hi)], "reasons": reasons, "asset_ids": [a["id"] for a in exp],
                        "has_open_opportunity": (aid, key) in open_opps})
        old = [a for a in g if a["installed_on"] < old_cut]
        if kind in (None, "replacement") and old:
            units = sum(a["qty"] for a in old)
            value = units * cspec["price"]
            key = f"replace:{cat}"
            reasons = [f"{units} unit(s) installed before {old_cut} (older than {age_years} years)"]
            if n_open:
                reasons.append(f"{n_open} open service ticket(s) on this equipment")
            out.append({**base, "kind": "replacement", "key": key, "plan": None, "plan_label": None, "units": units,
                        "annual_value": round(value), "margin_pct": cspec["margin"], "probability": prob,
                        "expected_gp": round(value * cspec["margin"] * prob), "warranty_basis": None,
                        "window": [str(min(a["installed_on"] for a in old)), str(max(a["installed_on"] for a in old))],
                        "reasons": reasons, "asset_ids": [a["id"] for a in old],
                        "has_open_opportunity": (aid, key) in open_opps})
    out.sort(key=lambda x: (-x["overdue_tickets"], -x["expected_gp"], x["account_id"], x["category"], x["kind"] != "amc"))
    return out


def summary(s: Session, account_ids: set[int] | None) -> dict[str, Any]:
    today = state.now.date()
    window = int(rules.get("service.warranty_alert_days"))
    assets = _assets(s, account_ids)
    c = candidates(s, account_ids)
    tickets = s.exec(select(ServiceTicket) if account_ids is None
                     else select(ServiceTicket).where(ServiceTicket.account_id.in_(list(account_ids)))).all()
    soon = today + timedelta(days=window)
    months: dict[str, dict[str, Any]] = {}  # units whose warranty ends each month, 3 months back to 9 ahead
    first = date(today.year, today.month, 1)
    for k in range(-3, 10):
        m = _add_months(first, k)
        months[f"{m:%Y-%m}"] = {"month": f"{m:%b %y}", "recorded": 0, "estimated": 0, "past": k < 0}
    for a in assets:
        b = months.get(f"{a['warranty_end_eff']:%Y-%m}")
        if b:
            b[a["warranty_basis"]] += a["qty"]
    return {
        "expiry_by_month": list(months.values()),
        "units_tracked": sum(a["qty"] for a in assets),
        "units_expiring": sum(a["qty"] for a in assets if today <= a["warranty_end_eff"] <= soon),
        "recorded_share": round(sum(a["warranty_basis"] == "recorded" for a in assets) / len(assets), 3) if assets else 0.0,
        "amc_arr": sum(x["annual_value"] for x in c if x["kind"] == "amc"),
        "replacement_value": sum(x["annual_value"] for x in c if x["kind"] == "replacement"),
        "expected_gp": sum(x["expected_gp"] for x in c),
        "candidates": len(c),
        "open_tickets": sum(1 for t in tickets if t.status != "resolved"),
        "overdue_tickets": sum(1 for t in tickets if t.status != "resolved" and
                               t.opened_at.date() < today - timedelta(days=int(rules.get("service.ticket_overdue_days")))),
        "is_synthetic": True,  # the installed base comes from the synthetic world
    }


def create_opportunity(s: Session, account_id: int, key: str, actor: str) -> Opportunity:
    from fastapi import HTTPException

    from app.services import ops

    cand = next((x for x in candidates(s, {account_id}) if x["key"] == key), None)
    if not cand:
        raise HTTPException(404, "no such service candidate for this partner")
    if cand["has_open_opportunity"]:
        raise HTTPException(409, "an open ServicePulse opportunity already exists for this")
    acc = s.get(Account, account_id)
    is_amc = cand["kind"] == "amc"
    title = (f"{cand['plan_label']} for {cand['units']} {cand['category_label']} — {acc.name}" if is_amc
             else f"Replace {cand['units']} ageing {cand['category_label']} — {acc.name}")
    return ops.create_routed_opportunity(
        s, acc, title=title, kind=OppKind.RECURRING if is_amc else OppKind.UPSELL,
        categories=[cand["plan"]] if is_amc else [cand["category"]],
        est_value=cand["annual_value"], est_margin=cand["annual_value"] * cand["margin_pct"],
        est_annuity=cand["annual_value"] if is_amc else 0.0, probability=cand["probability"],
        why=cand["reasons"], actor=actor, origin="ServicePulse",
        extra={"service_key": key, "asset_ids": cand["asset_ids"], "warranty_basis": cand["warranty_basis"]})
