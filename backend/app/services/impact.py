"""Impact twin: one view of the money the Phase 2b features have found, placed on a map.

Everything here is an aggregate of numbers other services already compute (no new model, no new data):
* AMC renewals and replacements (ServicePulse candidates), unclaimed rebates (RebateIQ), margin gap to explain
  (MarginLeak), pipeline blocked by stock (StockSense), project value under conflict review (ChannelGuard).
* Values are *identified potential*, not realised revenue. How much is captured is a what-if the screen lets the
  viewer set; nothing here assumes a capture rate.
* Per-city figures come from the partner's city; hubs carry their stock health share.
"""

from __future__ import annotations

from typing import Any

from sqlmodel import Session, select

from app.data import catalog as C
from app.models import Account, ProjectRegistration, RegistrationConflict, Warehouse
from app.services import marginleak, rebateiq, servicepulse, stock


def build(s: Session, account_ids: set[int] | None) -> dict[str, Any]:
    acc_city = dict(s.exec(select(Account.id, Account.city)).all())
    cands = servicepulse.candidates(s, account_ids)
    missed = rebateiq.missed(s, account_ids)
    margin = marginleak.exceptions(s, account_ids)
    short = stock.shortages(s)
    conflicts = s.exec(select(RegistrationConflict).where(RegistrationConflict.status == "open")).all()
    conflict_value = 0.0
    for c in conflicts:
        for rid in (c.registration_id, c.other_registration_id):
            r = s.get(ProjectRegistration, rid)
            if r and (account_ids is None or r.partner_account_id in account_ids):
                conflict_value = max(conflict_value, r.est_value)  # one project, so count its value once

    amc = [c for c in cands if c["kind"] == "amc"]
    rep = [c for c in cands if c["kind"] == "replacement"]
    levers = [
        {"key": "amc", "feature": "ServicePulse", "label": "AMC renewals", "value": sum(c["annual_value"] for c in amc),
         "per": "year", "count": len(amc), "unit": "partner × category",
         "basis": "Units whose warranty ends within the alert window and whose partner bought no service plan in 12 months",
         "route": "/app/service"},
        {"key": "replace", "feature": "ServicePulse", "label": "Ageing hardware refresh", "value": sum(c["annual_value"] for c in rep),
         "per": "one-off", "count": len(rep), "unit": "partner × category",
         "basis": "Installed units older than the replacement-age rule, at list price", "route": "/app/service"},
        {"key": "rebates", "feature": "RebateIQ", "label": "Unclaimed partner rebates", "value": sum(m["accrued"] for m in missed),
         "per": "one-off", "count": len(missed), "unit": "partner-quarters",
         "basis": "Slabs reached in closed quarters with no claim filed; recovering them is partner goodwill, not CNL revenue",
         "route": "/app/rebates", "partner_side": True},
        {"key": "margin", "feature": "MarginLeak", "label": "Margin gap to investigate", "value": margin["totals"]["leak"],
         "per": f"{margin['period']['days']} days", "count": len(margin["items"]), "unit": "exceptions",
         "basis": "Expected minus realised gross profit from price concessions and freight", "route": "/app/margin"},
        {"key": "stock", "feature": "StockSense", "label": "Pipeline blocked by stock", "value": short["blocked_value"],
         "per": "open pipeline", "count": len(short["blocked"]), "unit": "SKUs out network-wide",
         "basis": "Open opportunities whose quoted SKU has no free unit in any hub; validated substitutes can unblock them",
         "route": "/app/stock"},
        {"key": "channel", "feature": "ChannelGuard", "label": "Project value under conflict review", "value": round(conflict_value),
         "per": "at stake", "count": len(conflicts), "unit": "open conflicts",
         "basis": "Registered projects two partners claim; a clean decision avoids a price war on them", "route": "/app/channel"},
    ]

    cities: dict[str, dict[str, Any]] = {}

    def add(city: str | None, key: str, v: float) -> None:
        if not city or city not in C.CITIES:
            return
        c = cities.setdefault(city, {"city": city, "region": C.CITIES[city][0], "lat": C.CITIES[city][1],
                                     "lng": C.CITIES[city][2], "total": 0.0, "by": {}})
        c["by"][key] = c["by"].get(key, 0.0) + v
        c["total"] += v

    for c in amc:
        add(c["city"], "amc", c["annual_value"])
    for c in rep:
        add(c["city"], "replace", c["annual_value"])
    for m in missed:
        add(acc_city.get(m["account_id"]), "rebates", m["accrued"])
    for e in margin["items"]:
        add(acc_city.get(e["account_id"]), "margin", e["leak"])

    health = {h["warehouse"]: h for h in short.get("hubs", [])}
    hubs = []
    for w in s.exec(select(Warehouse)).all():
        h = health.get(w.code)
        if not h or w.city not in C.CITIES:
            continue
        n = sum(h[k] for k in ("out", "low", "healthy", "overstock", "no_recent_demand", "none")) or 1
        hubs.append({"code": w.code, "city": w.city, "region": w.region, "lat": C.CITIES[w.city][1], "lng": C.CITIES[w.city][2],
                     "healthy_share": round(h["healthy"] / n, 3), "short_share": round((h["out"] + h["low"]) / n, 3),
                     "free_units": h["free_units"], "is_synthetic": bool(w.is_synthetic)})

    return {"levers": levers,
            "cities": sorted(({**c, "total": round(c["total"]), "by": {k: round(v) for k, v in c["by"].items()}}
                              for c in cities.values()), key=lambda c: -c["total"]),
            "hubs": hubs,
            "is_synthetic": True,
            "label": "Identified potential from the synthetic demo world, not realised revenue"}
