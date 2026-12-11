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

import pandas as pd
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


def _assets(s: Session, account_ids: set[int] | None) -> pd.DataFrame:
    q = select(InstalledAsset).where(InstalledAsset.category.in_(list(C.ANNUITY_FOR)))
    if account_ids is not None:
        q = q.where(InstalledAsset.account_id.in_(list(account_ids)))
    rows = []
    for a in s.exec(q).all():
        end, basis = warranty(a)
        rows.append({**a.model_dump(), "warranty_end_eff": end, "warranty_basis": basis})
    return pd.DataFrame(rows)


def _covered(s: Session, account_ids: set[int] | None) -> set[tuple[int, str]]:
    """(account, plan category) pairs with a service-plan purchase in the last 12 months."""
    since = state.now.date() - timedelta(days=365)
    q = select(Transaction.account_id, Transaction.category).where(Transaction.category.in_(list(RECURRING_CATS)),
                                                                   Transaction.tx_date > since)
    if account_ids is not None:
        q = q.where(Transaction.account_id.in_(list(account_ids)))
    return set(s.exec(q).all())


def _open_tickets(s: Session, account_ids: set[int] | None) -> pd.DataFrame:
    q = select(ServiceTicket).where(ServiceTicket.status != "resolved")
    if account_ids is not None:
        q = q.where(ServiceTicket.account_id.in_(list(account_ids)))
    return pd.DataFrame([t.model_dump() for t in s.exec(q).all()])


def candidates(s: Session, account_ids: set[int] | None = None, kind: str | None = None) -> list[dict[str, Any]]:
    today = state.now.date()
    window = int(rules.get("service.warranty_alert_days"))
    age_limit = int(rules.get("service.replacement_age_years")) * 365
    prob = float(rules.get("service.amc_probability"))
    overdue_days = int(rules.get("service.ticket_overdue_days"))
    df = _assets(s, account_ids)
    if df.empty:
        return []
    covered = _covered(s, account_ids)
    tickets = _open_tickets(s, account_ids)
    names = {a.id: (a.name, a.city, a.region) for a in s.exec(select(Account)).all()}
    open_opps = {(o.account_id, o.explanation.get("service_key"))
                 for o in s.exec(select(Opportunity).where(Opportunity.status.in_([x.value for x in OPEN_STATUSES]))).all()
                 if o.explanation.get("origin") == "ServicePulse"}
    out: list[dict[str, Any]] = []
    for (aid, cat), g in df.groupby(["account_id", "category"]):
        plan = C.ANNUITY_FOR[cat]
        pspec, cspec = C.CATEGORIES[plan], C.CATEGORIES[cat]
        tk = tickets[tickets["account_id"] == aid] if not tickets.empty else tickets
        n_open = 0 if tk.empty else len(tk[tk["asset_id"].isin(g["id"])])
        n_overdue = 0 if tk.empty else int((pd.to_datetime(tk[tk["asset_id"].isin(g["id"])]["opened_at"]).dt.date
                                            < today - timedelta(days=overdue_days)).sum())
        name, city, region = names.get(int(aid), ("", "", ""))
        base = {"account_id": int(aid), "account": name, "city": city, "region": region, "category": cat,
                "category_label": cspec["label"], "open_tickets": n_open, "overdue_tickets": n_overdue}
        # AMC: warranty ending (or just ended) inside the window, and no plan bought in 12 months
        lo, hi = today - timedelta(days=window), today + timedelta(days=window)
        exp = g[(g["warranty_end_eff"] >= lo) & (g["warranty_end_eff"] <= hi)]
        if (kind in (None, "amc")) and not exp.empty and (int(aid), plan) not in covered:
            units = int(exp["qty"].sum())
            annual = units * pspec["price"] * 12 / pspec["recurring"]
            key = f"amc:{cat}"
            reasons = [f"{units} unit(s) of {cspec['label']} have warranty ending between {exp['warranty_end_eff'].min()} "
                       f"and {exp['warranty_end_eff'].max()}",
                       f"No {pspec['label']} bought in the last 12 months"]
            basis = "recorded" if (exp["warranty_basis"] == "recorded").all() else "estimated"
            if basis == "estimated":
                reasons.append(f"Warranty dates are ESTIMATED from the standard {int(rules.get('service.standard_warranty_months'))}"
                               "-month term (no recorded warranty date)")
            if n_open:
                reasons.append(f"{n_open} open service ticket(s) on this equipment ({n_overdue} overdue)")
            out.append({**base, "kind": "amc", "key": key, "plan": plan, "plan_label": pspec["label"], "units": units,
                        "annual_value": round(annual), "margin_pct": pspec["margin"], "probability": prob,
                        "expected_gp": round(annual * pspec["margin"] * prob), "warranty_basis": basis,
                        "window": [str(exp["warranty_end_eff"].min()), str(exp["warranty_end_eff"].max())],
                        "reasons": reasons, "asset_ids": [int(x) for x in exp["id"]],
                        "has_open_opportunity": (int(aid), key) in open_opps})
        old = g[pd.to_datetime(g["installed_on"]).dt.date < today - timedelta(days=age_limit)]
        if (kind in (None, "replacement")) and not old.empty:
            units = int(old["qty"].sum())
            value = units * cspec["price"]
            key = f"replace:{cat}"
            reasons = [f"{units} unit(s) installed before {today - timedelta(days=age_limit)} "
                       f"(older than {int(rules.get('service.replacement_age_years'))} years)"]
            if n_open:
                reasons.append(f"{n_open} open service ticket(s) on this equipment")
            out.append({**base, "kind": "replacement", "key": key, "plan": None, "plan_label": None, "units": units,
                        "annual_value": round(value), "margin_pct": cspec["margin"], "probability": prob,
                        "expected_gp": round(value * cspec["margin"] * prob), "warranty_basis": None,
                        "window": [str(old["installed_on"].min()), str(old["installed_on"].max())],
                        "reasons": reasons, "asset_ids": [int(x) for x in old["id"]],
                        "has_open_opportunity": (int(aid), key) in open_opps})
    out.sort(key=lambda x: (-x["overdue_tickets"], -x["expected_gp"]))
    return out


def summary(s: Session, account_ids: set[int] | None) -> dict[str, Any]:
    today = state.now.date()
    window = int(rules.get("service.warranty_alert_days"))
    df = _assets(s, account_ids)
    c = candidates(s, account_ids)
    tickets = s.exec(select(ServiceTicket) if account_ids is None
                     else select(ServiceTicket).where(ServiceTicket.account_id.in_(list(account_ids)))).all()
    expiring = df[(df["warranty_end_eff"] >= today) & (df["warranty_end_eff"] <= today + timedelta(days=window))] if not df.empty else df
    return {
        "units_tracked": int(df["qty"].sum()) if not df.empty else 0,
        "units_expiring": int(expiring["qty"].sum()) if not df.empty else 0,
        "recorded_share": round(float((df["warranty_basis"] == "recorded").mean()), 3) if not df.empty else 0.0,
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
