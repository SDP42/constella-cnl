"""Partner health 360: one explainable score per partner from the signals the other screens already compute.

Each component is 0-100 (higher = healthier) with its formula shown next to it:
  payment      clip((95 - average payment days) / 75)            same term as the credit score
  credit       1 - credit used / credit limit                    headroom
  margin       1 - margin gap / expected GP (MarginLeak window)  100 when no exception
  warranty     1 - units with lapsing cover and no plan / units with a service plan category (ServicePulse)
  rebates      best progress toward the top slab of any scheme this quarter (RebateIQ)
  channel      100 with no open conflict, 50 per open conflict involving the partner (floor 0) (ChannelGuard)
Overall = weighted mean (payment 25, margin 20, credit 15, warranty 15, rebates 15, channel 10).
The weights are prototype assumptions, not CNL policy, and are returned with the score.
"""

from __future__ import annotations

from typing import Any

from fastapi import HTTPException
from sqlmodel import Session, func, select

from app.models import Account, InstalledAsset, ProjectRegistration, RegistrationConflict
from app.services import marginleak, rebateiq, servicepulse

WEIGHTS = {"payment": 0.25, "margin": 0.20, "credit": 0.15, "warranty": 0.15, "rebates": 0.15, "channel": 0.10}


def _clip(v: float) -> float:
    return max(0.0, min(1.0, v))


def score(s: Session, account_id: int) -> dict[str, Any]:
    a = s.get(Account, account_id)
    if not a:
        raise HTTPException(404, "account not found")
    ids = {account_id}
    comps: dict[str, dict[str, Any]] = {}
    actions: list[dict[str, Any]] = []

    pay = _clip((95 - a.avg_payment_days) / 75)
    comps["payment"] = {"score": pay, "label": "Payment behaviour", "detail": f"pays in {a.avg_payment_days} days on average"}
    if a.avg_payment_days > 60:
        actions.append({"text": f"Collections: average payment is {a.avg_payment_days} days", "route": "/app/collections"})

    credit = _clip(1 - a.credit_used / max(1.0, a.credit_limit))
    comps["credit"] = {"score": credit, "label": "Credit headroom",
                       "detail": f"₹{a.credit_used:,.0f} used of ₹{a.credit_limit:,.0f}"}

    m = marginleak.exceptions(s, ids)
    exp_gp, leak = float(m["totals"]["expected_gp"]), sum(x["leak"] for x in m["items"])
    margin = _clip(1 - leak / exp_gp) if exp_gp > 0 else 1.0
    comps["margin"] = {"score": margin, "label": "Margin discipline",
                       "detail": f"{len(m['items'])} exception(s), gap ₹{leak:,.0f} in {m['period']['days']} days" if m["items"]
                       else "no margin exception in the window"}
    if m["items"]:
        actions.append({"text": f"Review {len(m['items'])} margin exception(s), ₹{leak:,.0f}", "route": "/app/margin"})

    tracked = s.exec(select(func.coalesce(func.sum(InstalledAsset.qty), 0))
                     .where(InstalledAsset.account_id == account_id,
                            InstalledAsset.category.in_(list(servicepulse.C.ANNUITY_FOR)))).one()
    cands = servicepulse.candidates(s, ids)
    lapsing = sum(c["units"] for c in cands if c["kind"] == "amc")
    warranty = _clip(1 - lapsing / tracked) if tracked else 1.0
    comps["warranty"] = {"score": warranty, "label": "Service cover",
                         "detail": f"{lapsing} of {tracked} units losing cover without a plan" if tracked else "no serviceable installed base"}
    for c in cands[:1]:
        actions.append({"text": f"Offer {c['plan_label'] or 'a refresh'} for {c['units']} {c['category_label']} (≈ ₹{c['annual_value']:,.0f})",
                        "route": "/app/service"})

    running = rebateiq.accruals(s, ids)
    slabs = {sc["id"]: sc["slabs"] for sc in rebateiq.load_schemes(s)}
    prog = max((_clip(r["turnover"] / slabs[r["scheme_id"]][-1][0]) for r in running if slabs.get(r["scheme_id"])), default=0.0)
    comps["rebates"] = {"score": prog, "label": "Scheme momentum",
                        "detail": f"best scheme at {prog * 100:.0f}% of its top slab this quarter" if running else "no scheme purchase this quarter"}
    unclaimed = rebateiq.missed(s, ids)
    if unclaimed:
        actions.append({"text": f"Remind about ₹{sum(x['accrued'] for x in unclaimed):,.0f} unclaimed rebates", "route": "/app/rebates"})

    regs = [r.id for r in s.exec(select(ProjectRegistration).where(ProjectRegistration.partner_account_id == account_id)).all()]
    open_c = len(s.exec(select(RegistrationConflict).where(RegistrationConflict.status == "open",
                        (RegistrationConflict.registration_id.in_(regs)) | (RegistrationConflict.other_registration_id.in_(regs)))).all()) if regs else 0
    comps["channel"] = {"score": _clip(1 - 0.5 * open_c), "label": "Channel conduct",
                        "detail": f"{open_c} open registration conflict(s)" if open_c else f"{len(regs)} registration(s), no open conflict"}
    if open_c:
        actions.append({"text": f"Resolve {open_c} registration conflict(s)", "route": "/app/channel"})

    overall = sum(WEIGHTS[k] * comps[k]["score"] for k in WEIGHTS)
    for k, c in comps.items():
        c["score"] = round(c["score"] * 100)
        c["weight"] = WEIGHTS[k]
    band = "strong" if overall >= 0.7 else "watch" if overall >= 0.5 else "at risk"
    return {"account_id": account_id, "account": a.name, "score": round(overall * 100), "band": band,
            "components": comps, "actions": actions[:4], "weights_note": "Prototype weights, not CNL policy",
            "is_synthetic": True}
