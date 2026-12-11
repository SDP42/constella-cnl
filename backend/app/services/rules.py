"""Configurable business rules.

Commercial thresholds used to be Python constants. They now live in the ``business_rule`` table with effective
dates and an approver, so a change is visible, dated and reversible. ``DEFAULTS`` holds the values the
hackathon build used; they are seeded unchanged, so moving to rules does not change any result.

* ``get(key)``   the value in force today (demo clock); falls back to the default if the table is not there yet.
* ``set_rule``   adds a new dated version, closes the previous one and writes an ``EntityEvent``. It never edits
                 or deletes an old version.

A version is in force on day d when ``effective_from <= d`` and (``effective_to`` is empty or ``d < effective_to``).
"""

from __future__ import annotations

from datetime import date
from typing import Any

from fastapi import HTTPException
from sqlalchemy.exc import OperationalError
from sqlmodel import Session, select

from app.core.db import engine
from app.models import BusinessRule
from app.services import events
from app.state import state

DEFAULTS_FROM = date(2026, 4, 1)  # start of FY27, when the prototype's assumptions were set

# key -> default value, unit, allowed range, description (the range rejects typos such as 25 for 0.25)
DEFAULTS: dict[str, dict[str, Any]] = {
    "finance.cost_of_capital": {"value": 0.12, "unit": "ratio / year", "min": 0.0, "max": 0.4,
                                "description": "Annual cost of money tied up in receivables "
                                               "(cost-of-credit line in the deal waterfall)"},
    "finance.freight_pct": {"value": 0.012, "unit": "ratio of list value", "min": 0.0, "max": 0.2,
                            "description": "Freight and handling cost as a share of list value"},
    "dealdesk.margin_floor": {"value": 0.025, "unit": "ratio of list value", "min": 0.0, "max": 0.3,
                              "description": "Pocket margin below which only the CFO may approve"},
    "dealdesk.rep_auto_max_discount": {"value": 0.03, "unit": "ratio", "min": 0.0, "max": 0.5,
                                       "description": "Largest discount a rep's request is auto-approved for"},
    "dealdesk.head_max_discount": {"value": 0.06, "unit": "ratio", "min": 0.0, "max": 0.5,
                                   "description": "Largest discount the sales head may approve; "
                                              "above this the CFO decides"},
    "stock.low_cover_days": {"value": 14, "unit": "days", "min": 1, "max": 120,
                             "description": "Free stock below this many days of demand is flagged low"},
    "stock.overstock_cover_days": {"value": 90, "unit": "days", "min": 15, "max": 720,
                                   "description": "Free stock above this many days of demand is flagged overstock"},
    "stock.transfer_days": {"value": 3, "unit": "days", "min": 0, "max": 30,
                            "description": "Assumed lead time to move stock between regional hubs"},
    "service.standard_warranty_months": {"value": 12, "unit": "months", "min": 0, "max": 120,
                                         "description": "Standard warranty term used to ESTIMATE warranty end when no "
                                                        "warranty date is recorded"},
    "service.warranty_alert_days": {"value": 90, "unit": "days", "min": 7, "max": 365,
                                    "description": "Warranties ending within this many days (or ended within it) "
                                                   "raise an AMC opportunity"},
    "service.replacement_age_years": {"value": 5, "unit": "years", "min": 1, "max": 15,
                                      "description": "Installed hardware older than this is a replacement candidate"},
    "service.amc_probability": {"value": 0.35, "unit": "ratio", "min": 0.01, "max": 0.95,
                                "description": "Assumed win probability for AMC and replacement offers "
                                               "(no trained model for service yet)"},
    "service.ticket_overdue_days": {"value": 7, "unit": "days", "min": 1, "max": 60,
                                    "description": "An open ticket older than this is flagged unresolved"},
    "rebate.claim_tolerance_pct": {"value": 0.01, "unit": "ratio", "min": 0.0, "max": 0.2,
                                   "description": "A claim within this share of the recomputed accrual counts as matching"},
    "rebate.lookback_quarters": {"value": 2, "unit": "quarters", "min": 1, "max": 8,
                                 "description": "Closed quarters checked for eligible but unclaimed rebates"},
    "channel.duplicate_threshold": {"value": 0.72, "unit": "similarity 0-1", "min": 0.3, "max": 0.99,
                                    "description": "Registrations this similar to another partner's are sent to "
                                                   "conflict review"},
    "channel.protection_days": {"value": 90, "unit": "days", "min": 7, "max": 365,
                                "description": "Deal protection granted to an approved registration"},
    "margin.lookback_days": {"value": 90, "unit": "days", "min": 30, "max": 365,
                             "description": "Window MarginLeak compares expected and realised gross profit over"},
    "margin.min_leak": {"value": 25000, "unit": "INR", "min": 0, "max": 10000000,
                        "description": "Smallest account x category gap listed as an exception"},
}

_cache: dict[str, list[BusinessRule]] | None = None


def _load() -> dict[str, list[BusinessRule]] | None:
    global _cache
    if _cache is None:
        try:
            with Session(engine) as s:
                rows = s.exec(select(BusinessRule).order_by(BusinessRule.effective_from)).all()
        except OperationalError:  # table not created yet (e.g. pure unit tests): use defaults, cache nothing
            return None
        out: dict[str, list[BusinessRule]] = {}
        for r in rows:
            out.setdefault(r.key, []).append(r)
        _cache = out
    return _cache


def invalidate() -> None:
    global _cache
    _cache = None


def _in_force(versions: list[BusinessRule], on: date) -> BusinessRule | None:
    for r in reversed(versions):
        if r.effective_from <= on and (r.effective_to is None or on < r.effective_to):
            return r
    return None


def get(key: str, on: date | None = None) -> Any:
    if key not in DEFAULTS:
        raise KeyError(f"unknown business rule {key!r}")
    loaded = _load()
    r = _in_force(loaded.get(key, []), on or state.now.date()) if loaded else None
    return r.value if r else DEFAULTS[key]["value"]


def ensure_defaults(s: Session) -> int:
    """Seed any rule that has no version yet. Safe to call on every start."""
    have = set(s.exec(select(BusinessRule.key)).all())
    n = 0
    for key, d in DEFAULTS.items():
        if key in have:
            continue
        s.add(BusinessRule(key=key, value=d["value"], unit=d["unit"], description=d["description"],
                           effective_from=DEFAULTS_FROM, approved_by="Prototype assumption (not a CNL policy)",
                           source="default", is_synthetic=False, created_at=state.now, created_by="system"))
        n += 1
    s.commit()
    invalidate()
    return n


def listing(s: Session) -> list[dict[str, Any]]:
    today = state.now.date()
    rows = s.exec(select(BusinessRule).order_by(BusinessRule.key, BusinessRule.effective_from)).all()
    by_key: dict[str, list[BusinessRule]] = {}
    for r in rows:
        by_key.setdefault(r.key, []).append(r)
    out = []
    for key, d in DEFAULTS.items():
        versions = by_key.get(key, [])
        cur = _in_force(versions, today)
        out.append({"key": key, "description": d["description"], "unit": d["unit"], "min": d["min"], "max": d["max"],
                    "default": d["value"], "value": cur.value if cur else d["value"],
                    "current": cur.model_dump() if cur else None,
                    "versions": [v.model_dump() for v in reversed(versions)]})
    return out


def set_rule(s: Session, key: str, value: float, effective_from: date | None, actor: str, role: str,
             note: str | None) -> BusinessRule:
    d = DEFAULTS.get(key)
    if not d:
        raise HTTPException(404, f"unknown business rule {key!r}")
    if not (d["min"] <= value <= d["max"]):
        raise HTTPException(422, f"{key} must be between {d['min']} and {d['max']} ({d['unit']})")
    today = state.now.date()
    start = effective_from or today
    if start < today:
        raise HTTPException(422, "a rule cannot take effect in the past")
    open_v = s.exec(select(BusinessRule).where(BusinessRule.key == key, BusinessRule.effective_to == None)  # noqa: E711
                    .order_by(BusinessRule.effective_from.desc())).first()
    if open_v and start <= open_v.effective_from:
        raise HTTPException(409, f"a version starting {open_v.effective_from} already exists; pick a later date")
    before = open_v.model_dump(mode="json") if open_v else None
    if open_v:
        open_v.effective_to = start
        open_v.updated_at = state.now
        s.add(open_v)
    new = BusinessRule(key=key, value=value, unit=d["unit"], description=d["description"], effective_from=start,
                       approved_by=f"{actor} ({role})", note=note, source="manual", is_synthetic=False,
                       created_at=state.now, created_by=actor)
    s.add(new)
    s.flush()
    events.record(s, "business_rule", key, actor, role, "updated", before=before,
                  after=new.model_dump(mode="json"), note=note)
    s.commit()
    s.refresh(new)
    invalidate()
    return new


