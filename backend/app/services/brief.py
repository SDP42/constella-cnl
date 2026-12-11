"""Morning brief: each seat's top three actions, drawn from the Phase 2b features.

One candidate per feature (its single most valuable open item in the seat's scope), then ordered by a per-role
preference so the brief is diverse and never ranks different kinds of money against each other.
Only features the role may use are considered (same permissions as the screens).
"""

from __future__ import annotations

from typing import Any

from sqlmodel import Session, select

from app.core.security import Principal
from app.models import ProjectRegistration, RegistrationConflict
from app.services import marginleak, rebateiq, servicepulse, stock

ORDER = {
    "head": ["margin", "channel", "service", "rebates", "stock"],
    "rep": ["service", "rebates", "stock", "margin"],
    "architect": ["stock", "service", "channel"],
    "steward": ["margin", "stock", "rebates", "service"],
}
NEEDS = {"margin": "margin:read", "channel": "registration:read", "service": "service:read", "rebates": "rebates:read",
         "stock": "stock:read"}


def build(s: Session, p: Principal, ids: set[int] | None) -> dict[str, Any]:
    order = [k for k in ORDER.get(p.role, []) if p.can(NEEDS[k])]
    items: dict[str, dict[str, Any]] = {}
    if "service" in order:
        c = next((x for x in servicepulse.candidates(s, ids) if not x["has_open_opportunity"]), None)
        if c:
            what = f"{c['plan_label']} renewal" if c["kind"] == "amc" else "hardware refresh"
            items["service"] = {"feature": "ServicePulse", "title": f"Call {c['account']} about a {what}",
                                "why": c["reasons"][0], "value": c["annual_value"],
                                "value_label": "per year" if c["kind"] == "amc" else "one-off", "route": "/app/service"}
    if "rebates" in order:
        m = next(iter(rebateiq.missed(s, ids)), None)
        if m:
            items["rebates"] = {"feature": "RebateIQ", "title": f"Remind {m['account']} to claim the {m['brand']} rebate",
                                "why": f"Reached {m['rate'] * 100:.1f}% slab in the quarter to {m['period_end']}, closed {m['days_since_close']} days ago",
                                "value": m["accrued"], "value_label": "owed to the partner", "route": "/app/rebates"}
    if "margin" in order:
        e = next((x for x in marginleak.exceptions(s, ids)["items"] if not x["review"]), None)
        if e:
            items["margin"] = {"feature": "MarginLeak", "title": f"Check pricing to {e['account']} on {e['category'].replace('_', ' ')}",
                               "why": e["reasons"][0]["detail"], "value": e["leak"], "value_label": "gap to explain",
                               "route": "/app/margin"}
    if "channel" in order:
        c = s.exec(select(RegistrationConflict).where(RegistrationConflict.status == "open")
                   .order_by(RegistrationConflict.similarity.desc())).first()
        if c:
            r = s.get(ProjectRegistration, c.registration_id)
            items["channel"] = {"feature": "ChannelGuard", "title": f"Decide who owns “{r.end_customer}”",
                                "why": f"Two partners registered it ({c.similarity * 100:.0f}% similar)",
                                "value": r.est_value, "value_label": "project value", "route": "/app/channel"}
    if "stock" in order:
        sh = stock.shortages(s, limit=5)
        b = next(iter(sh["blocked"]), None)
        if b:
            items["stock"] = {"feature": "StockSense", "title": f"Unblock {b['label']} deals with a validated substitute",
                              "why": f"{b['opportunities']} open opportunities quote {b['sku']}, which no hub has free",
                              "value": b["value"], "value_label": "pipeline blocked", "route": "/app/stock"}
        elif sh["short"]:
            x = sh["short"][0]
            items["stock"] = {"feature": "StockSense", "title": f"Replenish {x['name']} at {x['warehouse']}",
                              "why": f"{x['state']} — {x['free']} free units, {x['days_cover'] or 0} days of cover",
                              "value": None, "value_label": None, "route": "/app/stock"}
    picked = [items[k] for k in order if k in items][:3]
    return {"role": p.role, "name": p.name, "items": picked, "is_synthetic": True}
