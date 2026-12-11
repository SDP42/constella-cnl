"""MarginLeak: expected vs realised gross profit, with reason codes, for human investigation.

Per account x category over the last ``margin.lookback_days`` (aggregated in SQL; no row-level frames in memory):
  list value      = sum(qty x product list price)
  standard cost   = sum(qty x list price x (1 - product margin %))
  freight         = invoiced amount x ``finance.freight_pct``
  expected GP     = list value - standard cost - freight on list value
  realised GP     = invoiced amount - standard cost - freight
  leak            = expected GP - realised GP (what price concessions and freight cost against list)

Reason codes (each says what to check, never what someone did):
  discount_above_rep_limit   invoiced below list by more than ``dealdesk.rep_auto_max_discount``: check an approval exists
  discount_above_head_limit  more than ``dealdesk.head_max_discount``: needs a documented exception
  below_margin_floor         realised GP % under ``dealdesk.margin_floor``
  unclaimed_rebate           the account has an eligible, unclaimed brand rebate (RebateIQ) that would offset part of it

These are exceptions requiring investigation. A difference can have legitimate causes (project pricing, approved
schemes, price changes, data errors); the screen and API never call it fraud. Reviewers record an outcome
(explained / action_needed) with a note; outcomes are kept as entity events.
"""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from fastapi import HTTPException
from sqlalchemy import case
from sqlmodel import Session, func, select

from app.models import Account, EntityEvent, Product, Transaction
from app.services import events, rebateiq, rules
from app.state import state

ENTITY = "margin_exception"


def exceptions(s: Session, account_ids: set[int] | None) -> dict[str, Any]:
    days = int(rules.get("margin.lookback_days"))
    rep_max, head_max = float(rules.get("dealdesk.rep_auto_max_discount")), float(rules.get("dealdesk.head_max_discount"))
    floor, freight, min_leak = float(rules.get("dealdesk.margin_floor")), float(rules.get("finance.freight_pct")), \
        float(rules.get("margin.min_leak"))
    start = state.now.date() - timedelta(days=days)
    lst = Transaction.qty * Product.unit_price
    q = (select(Transaction.account_id, Transaction.category, func.count(), func.sum(lst), func.sum(Transaction.amount),
                func.sum(lst * (1 - Product.margin_pct)),
                func.sum(case((Transaction.amount < lst * (1 - rep_max), 1), else_=0)),
                func.sum(case((Transaction.amount < lst * (1 - head_max), 1), else_=0)))
         .join(Product, Product.sku == Transaction.sku)
         .where(Transaction.tx_date >= start, Transaction.tx_date <= state.now.date())
         .group_by(Transaction.account_id, Transaction.category))
    if account_ids is not None:
        q = q.where(Transaction.account_id.in_(list(account_ids)))
    rows = s.exec(q).all()
    names = {a.id: (a.name, a.region) for a in s.exec(select(Account)).all()}
    unclaimed: dict[int, float] = {}
    for m in rebateiq.missed(s, account_ids):
        unclaimed[m["account_id"]] = unclaimed.get(m["account_id"], 0.0) + m["accrued"]
    reviewed = {e.entity_id: e for e in s.exec(select(EntityEvent).where(EntityEvent.entity == ENTITY)
                                               .order_by(EntityEvent.ts)).all()}
    period = f"{start}..{state.now.date()}"
    out, totals = [], {"expected_gp": 0.0, "realised_gp": 0.0, "leak": 0.0}
    for aid, cat, n, list_v, amt, cost, over_rep, over_head in rows:
        exp_gp = list_v - cost - list_v * freight
        real_gp = amt - cost - amt * freight
        leak = exp_gp - real_gp
        totals["expected_gp"] += exp_gp
        totals["realised_gp"] += real_gp
        totals["leak"] += leak
        disc = 1 - amt / list_v if list_v else 0.0
        real_pct = real_gp / amt if amt else 0.0
        reasons = []
        if over_head:
            reasons.append({"code": "discount_above_head_limit", "detail": f"{over_head} of {n} invoices more than "
                            f"{head_max:.0%} below list: needs a documented exception"})
        elif over_rep:
            reasons.append({"code": "discount_above_rep_limit", "detail": f"{over_rep} of {n} invoices more than "
                            f"{rep_max:.0%} below list: check a deal-desk approval exists"})
        if real_pct < floor:
            reasons.append({"code": "below_margin_floor", "detail": f"realised GP {real_pct:.1%} is under the "
                            f"{floor:.1%} floor"})
        if unclaimed.get(aid):
            reasons.append({"code": "unclaimed_rebate", "detail": f"₹{unclaimed[aid]:,.0f} eligible rebate not yet "
                            "claimed for this account (RebateIQ)"})
        if leak < min_leak or not any(r["code"] != "unclaimed_rebate" for r in reasons):
            continue
        key = f"{aid}:{cat}:{period}"
        ev = reviewed.get(key)
        out.append({"key": key, "account_id": aid, "account": names.get(aid, ("", ""))[0], "region": names.get(aid, ("", ""))[1],
                    "category": cat, "invoices": n, "list_value": round(list_v), "invoiced": round(amt),
                    "avg_discount": round(disc, 4), "expected_gp": round(exp_gp), "realised_gp": round(real_gp),
                    "realised_gp_pct": round(real_pct, 4), "leak": round(leak), "reasons": reasons,
                    "review": {"outcome": ev.action, "by": ev.actor, "note": ev.note, "at": ev.ts} if ev else None})
    out.sort(key=lambda x: -x["leak"])
    by_reason: dict[str, int] = {}
    for x in out:
        for r in x["reasons"]:
            by_reason[r["code"]] = by_reason.get(r["code"], 0) + 1
    return {"period": {"start": start, "end": state.now.date(), "days": days}, "items": out,
            "totals": {k: round(v) for k, v in totals.items()}, "by_reason": by_reason,
            "rules": {"rep_auto_max_discount": rep_max, "head_max_discount": head_max, "margin_floor": floor,
                      "freight_pct": freight, "min_leak": min_leak},
            "is_synthetic": True, "label": "Exceptions requiring investigation, computed from synthetic transactions"}


def review(s: Session, key: str, outcome: str, note: str, actor: str, role: str, account_ids: set[int] | None) -> dict[str, Any]:
    try:
        aid = int(key.split(":", 1)[0])
    except ValueError:
        raise HTTPException(422, "bad exception key") from None
    if account_ids is not None and aid not in account_ids:
        raise HTTPException(403, "outside your scope")
    if not any(x["key"] == key for x in exceptions(s, {aid})["items"]):
        raise HTTPException(404, "no such open exception in the current window")
    ev = events.record(s, ENTITY, key, actor, role, outcome, note=note)
    s.commit()
    return {"key": key, "outcome": ev.action, "by": ev.actor, "note": ev.note, "at": ev.ts}
