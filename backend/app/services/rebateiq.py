"""RebateIQ: scheme eligibility, accruals, claims, missed claims and scheme ROI.

Rules (all deterministic, no model):
* Quarterly turnover = a partner's invoiced amount for the scheme's brand in the calendar quarter (CNL transactions).
* Slab reached = highest slab whose threshold <= turnover. Accrued rebate = turnover x that slab's rate
  (the rate applies to the whole quarter's turnover, as in the existing Scheme Slab Alerts).
* Claims are allowed only for a closed quarter. At submission the claim is validated against the recomputed accrual:
  ``matches`` within the tolerance rule, else ``over_claim`` / ``under_claim``; ``not_eligible`` when no slab was reached.
  Validation never approves anything: a person with ``claims:approve`` approves, rejects and marks payment.
* Missed claims: eligible partner-quarters in the last ``rebate.lookback_quarters`` closed quarters with no claim.
* Scheme ROI is a before/after comparison of participating partners' brand gross profit (quarter vs previous
  quarter) against the rebate cost. It is NOT causal: seasonality and other drivers are not removed.

Scheme definitions are seeded from ``catalog.BRAND_SCHEMES`` (labelled synthetic: they are prototype assumptions,
not CNL's actual brand programmes) and can be changed in the tables.
"""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any

import pandas as pd
from fastapi import HTTPException
from sqlmodel import Session, func, select

from app.data import catalog as C
from app.models import Account, Outbox, Product, RebateClaim, Scheme, SchemeSlab, Transaction
from app.services import events, rules
from app.state import state

SEED_FROM = date(2026, 4, 1)


# ------------------------------------------------------------------ periods
def quarter_of(d: date) -> tuple[date, date]:
    q0 = (d.month - 1) // 3 * 3 + 1
    start = date(d.year, q0, 1)
    nxt = date(d.year + (q0 + 2) // 12, (q0 + 2) % 12 + 1, 1)
    return start, nxt - timedelta(days=1)


def previous_quarter(start: date) -> tuple[date, date]:
    return quarter_of(start - timedelta(days=1))


def closed_quarters(n: int) -> list[tuple[date, date]]:
    cur, _ = quarter_of(state.now.date())
    out, q = [], cur
    for _ in range(n):
        q = previous_quarter(q)[0]
        out.append(quarter_of(q))
    return out


# ------------------------------------------------------------------ seed + load
def ensure_seed(s: Session) -> int:
    if s.exec(select(func.count()).select_from(Scheme)).one():
        return 0
    prov = {"source": "synthetic_demo", "is_synthetic": True, "created_at": state.now, "created_by": "demo seed"}
    for sc in C.BRAND_SCHEMES:
        s.add(Scheme(id=sc["id"], brand=sc["brand"], name=sc["name"], starts_on=SEED_FROM, **prov))
    s.flush()
    for sc in C.BRAND_SCHEMES:
        for thr, rate in sc["slabs"]:
            s.add(SchemeSlab(scheme_id=sc["id"], threshold=thr, rate=rate, **prov))
    s.commit()
    return len(C.BRAND_SCHEMES)


def load_schemes(s: Session, on: date | None = None) -> list[dict[str, Any]]:
    """Active schemes in the shape the existing slab code uses: {id, brand, name, period_days, slabs[[thr, rate]]}.
    Falls back to the catalogue when the tables are empty (e.g. before the first seed)."""
    on = on or state.now.date()
    rows = s.exec(select(Scheme).where(Scheme.status == "active")).all()
    if not rows:
        return C.BRAND_SCHEMES
    slabs: dict[str, list[list[float]]] = {}
    for sl in s.exec(select(SchemeSlab).order_by(SchemeSlab.threshold)).all():
        slabs.setdefault(sl.scheme_id, []).append([sl.threshold, sl.rate])
    return [{"id": r.id, "brand": r.brand, "name": r.name, "period_days": 90, "slabs": slabs.get(r.id, []),
             "is_synthetic": r.is_synthetic}
            for r in rows if r.starts_on <= on and (r.ends_on is None or on <= r.ends_on)]


def slab_for(slabs: list[list[float]], turnover: float) -> tuple[float, float | None, float | None]:
    """(rate reached, next threshold, next rate)."""
    reached = [sl for sl in slabs if turnover >= sl[0]]
    nxt = next((sl for sl in slabs if turnover < sl[0]), None)
    return (reached[-1][1] if reached else 0.0), (nxt[0] if nxt else None), (nxt[1] if nxt else None)


# ------------------------------------------------------------------ turnover
def _brand_turnover(s: Session, brand: str, start: date, end: date, account_ids: set[int] | None) -> pd.DataFrame:
    q = (select(Transaction.account_id, func.sum(Transaction.amount), func.sum(Transaction.gross_margin))
         .join(Product, Product.sku == Transaction.sku)
         .where(Product.brand == brand, Transaction.tx_date >= start, Transaction.tx_date <= end)
         .group_by(Transaction.account_id))
    if account_ids is not None:
        q = q.where(Transaction.account_id.in_(list(account_ids)))
    return pd.DataFrame(s.exec(q).all(), columns=["account_id", "turnover", "gp"])


def accruals(s: Session, account_ids: set[int] | None, period: tuple[date, date] | None = None) -> list[dict[str, Any]]:
    """Per partner and scheme for one quarter (default: the running one): turnover, slab, accrual, gap to next slab."""
    start, end = period or quarter_of(state.now.date())
    running = end >= state.now.date()
    names = {a.id: a.name for a in s.exec(select(Account)).all()}
    out = []
    for sc in load_schemes(s, start):
        df = _brand_turnover(s, sc["brand"], start, min(end, state.now.date()), account_ids)
        for r in df.itertuples():
            rate, nthr, nrate = slab_for(sc["slabs"], r.turnover)
            out.append({"scheme_id": sc["id"], "scheme": sc["name"], "brand": sc["brand"], "account_id": int(r.account_id),
                        "account": names.get(int(r.account_id), ""), "period_start": start, "period_end": end,
                        "running": running, "turnover": round(r.turnover), "rate": rate,
                        "accrued": round(r.turnover * rate), "next_threshold": nthr, "next_rate": nrate,
                        "gap_to_next": round(nthr - r.turnover) if nthr else None,
                        "gain_at_next": round(nthr * nrate - r.turnover * rate) if nthr else None,
                        "is_synthetic": sc.get("is_synthetic", True)})
    return sorted(out, key=lambda x: -x["accrued"])


def missed(s: Session, account_ids: set[int] | None) -> list[dict[str, Any]]:
    claimed = {(c.scheme_id, c.account_id, c.period_start) for c in s.exec(select(RebateClaim)).all()}
    out = []
    for q in closed_quarters(int(rules.get("rebate.lookback_quarters"))):
        for a in accruals(s, account_ids, q):
            if a["accrued"] > 0 and (a["scheme_id"], a["account_id"], a["period_start"]) not in claimed:
                out.append({**a, "days_since_close": (state.now.date() - a["period_end"]).days})
    return sorted(out, key=lambda x: -x["accrued"])


def validate(s: Session, scheme_id: str, account_id: int, period_start: date, amount: float) -> dict[str, Any]:
    start, end = quarter_of(period_start)
    if start != period_start:
        raise HTTPException(422, "period_start must be the first day of a calendar quarter")
    if end >= state.now.date():
        raise HTTPException(422, "claims can be made only after the quarter has closed")
    sc = next((x for x in load_schemes(s, start) if x["id"] == scheme_id), None)
    if not sc:
        raise HTTPException(404, "scheme not active in that quarter")
    df = _brand_turnover(s, sc["brand"], start, end, {account_id})
    turnover = float(df["turnover"].sum()) if not df.empty else 0.0
    rate, _, _ = slab_for(sc["slabs"], turnover)
    validated = round(turnover * rate)
    tol = float(rules.get("rebate.claim_tolerance_pct"))
    if rate == 0:
        verdict = "not_eligible"
    elif amount > validated * (1 + tol):
        verdict = "over_claim"
    elif amount < validated * (1 - tol):
        verdict = "under_claim"
    else:
        verdict = "matches"
    return {"period_start": start, "period_end": end, "turnover": round(turnover), "rate": rate,
            "validated": validated, "validation": verdict}


def submit(s: Session, scheme_id: str, account_id: int, period_start: date, amount: float, actor: str, role: str,
           note: str | None) -> RebateClaim:
    if s.exec(select(RebateClaim).where(RebateClaim.scheme_id == scheme_id, RebateClaim.account_id == account_id,
                                        RebateClaim.period_start == period_start)).first():
        raise HTTPException(409, "a claim for this scheme and quarter already exists (duplicate claim)")
    v = validate(s, scheme_id, account_id, period_start, amount)
    c = RebateClaim(scheme_id=scheme_id, account_id=account_id, period_start=v["period_start"], period_end=v["period_end"],
                    amount_claimed=amount, turnover_validated=v["turnover"], rate_validated=v["rate"],
                    amount_validated=v["validated"], validation=v["validation"], submitted_by=f"{actor} ({role})",
                    submitted_at=state.now, note=note, source="manual", is_synthetic=False, created_at=state.now,
                    created_by=actor)
    s.add(c)
    s.flush()
    events.record(s, "rebate_claim", c.id, actor, role, "submitted", after=c.model_dump(mode="json"))
    s.commit()
    s.refresh(c)
    return c


def decide(s: Session, cid: int, decision: str, actor: str, role: str, amount: float | None, note: str | None) -> RebateClaim:
    c = s.get(RebateClaim, cid)
    if not c:
        raise HTTPException(404, "claim not found")
    allowed = {"approve": {"submitted"}, "reject": {"submitted"}, "pay": {"approved"}}
    if c.status not in allowed[decision]:
        raise HTTPException(409, f"cannot {decision} a claim that is {c.status}")
    before = {"status": c.status, "approved_amount": c.approved_amount}
    if decision == "approve":
        if c.validation == "not_eligible":
            raise HTTPException(422, "the partner did not reach any slab in that quarter")
        c.approved_amount = amount if amount is not None else min(c.amount_claimed, c.amount_validated)
        if c.approved_amount > c.amount_validated * (1 + float(rules.get("rebate.claim_tolerance_pct"))) and not note:
            raise HTTPException(422, "approving above the validated amount needs a note")
        c.status = "approved"
    elif decision == "reject":
        if not note:
            raise HTTPException(422, "a rejection needs a reason")
        c.status = "rejected"
    else:
        c.status, c.paid_at = "paid", state.now
    if decision != "pay":
        c.decided_by, c.decided_at = f"{actor} ({role})", state.now
    c.note = note or c.note
    c.updated_at = state.now
    s.add(c)
    events.record(s, "rebate_claim", c.id, actor, role, decision, before=before,
                  after={"status": c.status, "approved_amount": c.approved_amount}, note=note)
    s.commit()
    s.refresh(c)
    return c


def remind(s: Session, scheme_id: str, account_id: int, period_start: date, actor: str, role: str) -> dict[str, Any]:
    m = next((x for x in missed(s, {account_id}) if x["scheme_id"] == scheme_id and x["period_start"] == period_start), None)
    if not m:
        raise HTTPException(404, "no unclaimed eligible rebate for that partner, scheme and quarter")
    acc = s.get(Account, account_id)
    body = (f"Hi {acc.name}, your {m['brand']} turnover of ₹{m['turnover']:,} in the quarter ending {m['period_end']} "
            f"qualifies for the {m['scheme']} at {m['rate'] * 100:.1f}%, about ₹{m['accrued']:,}. "
            "Submit your claim from the Constella partner workspace.")
    s.add(Outbox(ts=state.now, channel="whatsapp", to=acc.name, subject=f"Unclaimed rebate: {m['scheme']}", body=body,
                 status="queued", account_id=account_id))
    events.record(s, "rebate_reminder", f"{scheme_id}:{account_id}:{period_start}", actor, role, "sent",
                  after={"amount": m["accrued"]})
    s.commit()
    return {"sent": True, "to": acc.name, "body": body}


def scheme_roi(s: Session) -> list[dict[str, Any]]:
    """Last closed quarter vs the one before, for partners who reached a slab. Before/after, not causal."""
    q = closed_quarters(1)[0]
    prev = previous_quarter(q[0])
    out = []
    for sc in load_schemes(s, q[0]):
        cur = _brand_turnover(s, sc["brand"], q[0], q[1], None)
        if cur.empty:
            continue
        cur["rate"] = cur["turnover"].map(lambda t: slab_for(sc["slabs"], t)[0])
        part = cur[cur["rate"] > 0]
        cost = float((part["turnover"] * part["rate"]).sum())
        before = _brand_turnover(s, sc["brand"], prev[0], prev[1], set(part["account_id"].astype(int)))
        d_gp = float(part["gp"].sum()) - float(before["gp"].sum() if not before.empty else 0.0)
        brand_turnover = float(cur["turnover"].sum())
        out.append({"scheme_id": sc["id"], "scheme": sc["name"], "brand": sc["brand"], "quarter": str(q[0]),
                    "participants": int(len(part)), "rebate_cost": round(cost), "gp_change": round(d_gp),
                    "roi": round((d_gp - cost) / cost, 2) if cost else None,
                    "margin_impact_pts": round(cost / brand_turnover * 100, 2) if brand_turnover else 0.0,
                    "method": "before/after (not causal)", "is_synthetic": sc.get("is_synthetic", True)})
    return out
