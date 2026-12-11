"""StockSense: inventory-aware solution intelligence.

* ``ensure_demo``   seeds four regional warehouses, one stock snapshot and the SKU compatibility pairs. Every seeded
                    row has ``source="synthetic_demo"`` and ``is_synthetic=True``: CNL's warehouse feed is not connected.
* ``levels``        free stock (on hand - reserved), days of cover and a state per SKU and warehouse.
* ``availability``  can ``qty`` units of a SKU ship to a region now: from the regional warehouse, by transfer from
                    another warehouse, or not at all (short). Replenishment dates come only from inbound POs that
                    carry a date; otherwise the date is reported as unknown.
* ``substitutes``   validated alternatives only (rows in ``sku_compatibility``), with price, margin and stock.
* ``check_bom``     availability for every line of a composed BOM, the best feasible substitute for short lines and
                    the re-costed alternative BOM.

Thresholds (low cover, overstock, transfer lead time) are business rules: see services/rules.py.
"""

from __future__ import annotations

import random
from datetime import date, timedelta
from typing import Any

import pandas as pd
from sqlmodel import Session, func, select

from app.data import catalog as C
from app.models import Product, SkuCompatibility, StockLevel, Transaction, Warehouse
from app.services import rules
from app.state import state

DEMO_SOURCE = "synthetic_demo"
DEMO_WAREHOUSES = [
    {"code": "WH-MUM", "name": "Mumbai regional hub", "city": "Mumbai", "region": "West"},
    {"code": "WH-DEL", "name": "Delhi regional hub", "city": "Delhi", "region": "North"},
    {"code": "WH-BLR", "name": "Bengaluru regional hub", "city": "Bengaluru", "region": "South"},
    {"code": "WH-KOL", "name": "Kolkata regional hub", "city": "Kolkata", "region": "East"},
]
DEMO_VALIDATION = ("Demo catalogue rule: same category, and either the same brand one tier up/down or the same tier "
                   "from another brand. Not yet validated by CNL's product team.")
RELATION_ORDER = {"equivalent": 0, "upgrade": 1, "downgrade": 2}
TIERS = {"0": "Essential", "1": "Pro", "2": "Max"}


def _tier(sku: str) -> str:
    return sku[-1]


# ------------------------------------------------------------------ demo seed
def _daily_demand(s: Session, days: int = 90) -> pd.DataFrame:
    """Average daily units sold per (sku, region) over the last ``days`` days of transactions."""
    from app.models import Account

    since = state.now.date() - timedelta(days=days)
    rows = s.exec(select(Transaction.sku, Account.region, func.sum(Transaction.qty))
                  .join(Account, Account.id == Transaction.account_id)
                  .where(Transaction.tx_date > since).group_by(Transaction.sku, Account.region)).all()
    return pd.DataFrame(rows, columns=["sku", "region", "units"]).assign(daily=lambda d: d["units"] / days)


def ensure_demo(s: Session) -> dict[str, int]:
    """Seed warehouses, a stock snapshot and compatibility pairs once. Does nothing if warehouses already exist."""
    if s.exec(select(func.count()).select_from(Warehouse)).one():
        return {"warehouses": 0, "stock_rows": 0, "pairs": 0}
    now, today = state.now, state.now.date()
    prov = {"source": DEMO_SOURCE, "is_synthetic": True, "created_at": now, "created_by": "demo seed"}
    s.add_all(Warehouse(**w, **prov) for w in DEMO_WAREHOUSES)
    s.flush()

    products = [p for p in s.exec(select(Product)).all() if not p.is_recurring]
    demand = _daily_demand(s).set_index(["sku", "region"])["daily"].to_dict()
    n_rows = 0
    for p in products:
        for w in DEMO_WAREHOUSES:
            r = random.Random(f"stock:{p.sku}:{w['code']}")
            daily = demand.get((p.sku, w["region"]), 0.0)
            cover = r.choice([0, 0, 6, 10, 18, 30, 45, 60, 75, 120])  # days of cover, deliberately uneven
            on_hand = int(round(daily * cover)) if daily else r.choice([0, 2, 5])
            reserved = int(on_hand * r.choice([0, 0, 0.1, 0.25]))
            inbound, eta = 0, None
            if cover < 15 and r.random() < 0.6:
                inbound = max(1, int(round(daily * 45)))
                eta = today + timedelta(days=r.randint(6, 35))
            s.add(StockLevel(warehouse_code=w["code"], sku=p.sku, on_hand=on_hand, reserved=reserved,
                             inbound=inbound, inbound_eta=eta, as_of=now, **prov))
            n_rows += 1

    by_cat: dict[str, list[Product]] = {}
    for p in products:
        by_cat.setdefault(p.category, []).append(p)
    n_pairs = 0
    for items in by_cat.values():
        for a in items:
            for b in items:
                if a.sku == b.sku:
                    continue
                if a.brand == b.brand and abs(int(_tier(a.sku)) - int(_tier(b.sku))) == 1:
                    rel = "upgrade" if _tier(b.sku) > _tier(a.sku) else "downgrade"
                elif a.brand != b.brand and _tier(a.sku) == _tier(b.sku):
                    rel = "equivalent"
                else:
                    continue
                s.add(SkuCompatibility(sku=a.sku, substitute_sku=b.sku, relation=rel, validated_by=DEMO_VALIDATION, **prov))
                n_pairs += 1
    s.commit()
    return {"warehouses": len(DEMO_WAREHOUSES), "stock_rows": n_rows, "pairs": n_pairs}


# ------------------------------------------------------------------ reads
def _stock(s: Session) -> pd.DataFrame:
    rows = s.exec(select(StockLevel, Warehouse.region).join(Warehouse, Warehouse.code == StockLevel.warehouse_code)).all()
    df = pd.DataFrame([{**sl.model_dump(), "region": reg} for sl, reg in rows])
    if df.empty:
        return df
    df["free"] = (df["on_hand"] - df["reserved"]).clip(lower=0)
    return df


def _state(free: int, daily: float) -> tuple[str, float | None]:
    if daily <= 0:
        return ("no_recent_demand" if free else "none"), None
    cover = free / daily
    if free == 0:
        return "out", 0.0
    if cover < rules.get("stock.low_cover_days"):
        return "low", round(cover, 1)
    if cover > rules.get("stock.overstock_cover_days"):
        return "overstock", round(cover, 1)
    return "healthy", round(cover, 1)


def levels(s: Session, sku: str | None = None, category: str | None = None, warehouse: str | None = None,
           state_filter: str | None = None, limit: int = 50, offset: int = 0) -> dict[str, Any]:
    df = _stock(s)
    if df.empty:
        return {"items": [], "total": 0, "limit": limit, "offset": offset}
    prods = {p.sku: p for p in s.exec(select(Product)).all()}
    demand = _daily_demand(s).set_index(["sku", "region"])["daily"].to_dict()
    out = []
    for r in df.itertuples():
        p = prods[r.sku]
        if (sku and r.sku != sku) or (category and p.category != category) or (warehouse and r.warehouse_code != warehouse):
            continue
        daily = demand.get((r.sku, r.region), 0.0)
        st, cover = _state(int(r.free), daily)
        if state_filter and st != state_filter:
            continue
        out.append({"warehouse": r.warehouse_code, "region": r.region, "sku": r.sku, "name": p.name, "brand": p.brand,
                    "category": p.category, "category_label": C.CATEGORIES[p.category]["label"],
                    "on_hand": int(r.on_hand), "reserved": int(r.reserved), "free": int(r.free),
                    "inbound": int(r.inbound), "inbound_eta": r.inbound_eta, "daily_demand": round(daily, 2),
                    "days_cover": cover, "state": st, "as_of": r.as_of, "source": r.source, "is_synthetic": bool(r.is_synthetic)})
    rank = {"out": 0, "low": 1, "overstock": 2, "healthy": 3, "no_recent_demand": 4, "none": 5}
    out.sort(key=lambda x: (rank[x["state"]], -(x["daily_demand"])))
    return {"items": out[offset:offset + limit], "total": len(out), "limit": limit, "offset": offset}


def availability(s: Session, sku: str, qty: int, region: str | None) -> dict[str, Any]:
    rows = s.exec(select(StockLevel, Warehouse.region).join(Warehouse, Warehouse.code == StockLevel.warehouse_code)
                  .where(StockLevel.sku == sku)).all()
    if not rows:
        return {"sku": sku, "needed": qty, "status": "unknown", "free_region": None, "free_network": None,
                "short_by": None, "ready_by": None, "reason": "No stock record for this SKU", "is_synthetic": False}
    free = {reg: max(0, sl.on_hand - sl.reserved) for sl, reg in rows}
    free_region = free.get(region, 0) if region else 0
    free_network = sum(free.values())
    synthetic = any(sl.is_synthetic for sl, _ in rows)
    today = state.now.date()
    base = {"sku": sku, "needed": qty, "free_region": free_region, "free_network": free_network, "is_synthetic": synthetic,
            "warehouses": [{"warehouse": sl.warehouse_code, "region": reg, "free": max(0, sl.on_hand - sl.reserved),
                            "inbound": sl.inbound, "inbound_eta": sl.inbound_eta} for sl, reg in rows]}
    if free_region >= qty:
        return {**base, "status": "in_region", "short_by": 0, "ready_by": today, "reason": "In stock at the regional hub"}
    if free_network >= qty:
        days = int(rules.get("stock.transfer_days"))
        return {**base, "status": "transfer", "short_by": 0, "ready_by": today + timedelta(days=days),
                "reason": f"Needs a transfer from another hub (about {days} days)"}
    short = qty - free_network
    dated = sorted((sl.inbound_eta, sl.inbound) for sl, _ in rows if sl.inbound and sl.inbound_eta)
    got, ready = 0, None
    for eta, n in dated:
        got += n
        if got >= short:
            ready = eta
            break
    reason = (f"Short by {short}; inbound purchase orders cover it by {ready}" if ready
              else f"Short by {short}; no dated inbound stock covers it, so no reliable replenishment date")
    return {**base, "status": "short", "short_by": short, "ready_by": ready, "reason": reason}


def substitutes(s: Session, sku: str, qty: int, region: str | None) -> list[dict[str, Any]]:
    """Validated substitutes for ``sku``, feasible ones first."""
    base = s.get(Product, sku)
    if not base:
        return []
    pairs = s.exec(select(SkuCompatibility).where(SkuCompatibility.sku == sku)).all()
    out = []
    for c in pairs:
        p = s.get(Product, c.substitute_sku)
        if not p:
            continue
        av = availability(s, p.sku, qty, region)
        out.append({"sku": p.sku, "name": p.name, "brand": p.brand, "relation": c.relation, "tier": TIERS.get(_tier(p.sku)),
                    "unit_price": p.unit_price, "margin_pct": p.margin_pct,
                    "price_delta_pct": round(p.unit_price / base.unit_price - 1, 4),
                    "margin_delta_pts": round(p.margin_pct - base.margin_pct, 4),
                    "availability": av, "feasible": av["status"] in ("in_region", "transfer"),
                    "validated_by": c.validated_by, "is_synthetic": bool(c.is_synthetic)})
    out.sort(key=lambda x: (not x["feasible"], RELATION_ORDER.get(x["relation"], 9), -x["margin_pct"]))
    return out


def default_sku(s: Session, category: str, brand: str) -> Product | None:
    """The SKU the composer quotes for a category: the brand's middle ("Pro") tier, else its cheapest."""
    items = sorted(s.exec(select(Product).where(Product.category == category, Product.brand == brand)).all(),
                   key=lambda p: p.unit_price)
    return next((p for p in items if _tier(p.sku) == "1"), items[0] if items else None)


def check_bom(s: Session, lines: list[dict[str, Any]], region: str | None) -> dict[str, Any]:
    """Adds ``sku``, ``availability`` and ``substitute`` to each line (in place) and returns the feasibility summary
    plus a re-costed alternative BOM when substitutes fix shortages."""
    included_value = ready_value = 0.0
    swaps, dates, unresolved = [], [], []
    alt_hw = alt_gp = base_hw = base_gp = 0.0
    for ln in lines:
        p = default_sku(s, ln["category"], ln["brand"])
        ln["sku"], ln["sku_name"] = (p.sku, p.name) if p else (None, None)
        ln["availability"], ln["substitute"] = None, None
        if not ln["include"] or not p:
            continue
        av = availability(s, p.sku, ln["qty"], region)
        ln["availability"] = av
        included_value += ln["amount"]
        base_hw += ln["amount"]
        base_gp += ln["amount"] * ln["margin_pct"]
        if av["status"] in ("in_region", "transfer"):
            ready_value += ln["amount"]
            dates.append(av["ready_by"])
            alt_hw += ln["amount"]
            alt_gp += ln["amount"] * ln["margin_pct"]
            continue
        best = next((x for x in substitutes(s, p.sku, ln["qty"], region) if x["feasible"]), None)
        if best:
            amt = best["unit_price"] * ln["qty"]
            ln["substitute"] = best
            swaps.append({"category": ln["category"], "label": ln["label"], "from_sku": p.sku, "from_name": p.name,
                          "to_sku": best["sku"], "to_name": best["name"], "relation": best["relation"], "qty": ln["qty"],
                          "amount_before": ln["amount"], "amount_after": round(amt), "margin_pct_after": best["margin_pct"]})
            alt_hw += amt
            alt_gp += amt * best["margin_pct"]
            dates.append(best["availability"]["ready_by"])
        else:
            unresolved.append(ln["label"])
            alt_hw += ln["amount"]
            alt_gp += ln["amount"] * ln["margin_pct"]
            if av["ready_by"]:
                dates.append(av["ready_by"])
    short_lines = [ln for ln in lines if ln.get("availability") and ln["availability"]["status"] == "short"]
    status = "ready" if not short_lines else ("blocked" if unresolved else "ready_with_substitutes")
    n_included = len([ln for ln in lines if ln.get("availability")])
    # a full delivery date exists only when every included line has one (stock, substitute or a dated inbound PO)
    full_date: date | None = max(dates) if dates and len(dates) == n_included else None
    feasibility = {
        "status": status,
        "score": round(ready_value / included_value, 3) if included_value else 1.0,
        "earliest_full_delivery": full_date,
        "short_lines": [ln["label"] for ln in short_lines],
        "unresolved": unresolved,
        "explain": ("Every line ships from stock." if status == "ready" else
                    f"{len(swaps)} short line(s) can be replaced by validated substitutes." if status == "ready_with_substitutes"
                    else f"No feasible validated substitute for: {', '.join(unresolved)}."),
        "is_synthetic": any(ln["availability"]["is_synthetic"] for ln in lines if ln.get("availability")),
    }
    alternative = None
    if swaps:
        alternative = {"swaps": swaps, "hardware": round(alt_hw), "gross_profit": round(alt_gp),
                       "gp_pct": round(alt_gp / max(1.0, alt_hw), 4), "delta_hardware": round(alt_hw - base_hw),
                       "delta_gross_profit": round(alt_gp - base_gp), "fully_feasible": not unresolved}
    return {"feasibility": feasibility, "alternative": alternative}


def shortages(s: Session, limit: int = 30) -> dict[str, Any]:
    """SKUs that are out or low somewhere, and the open opportunity value whose quoted SKU is short network-wide."""
    from app.models import OPEN_STATUSES, Opportunity

    lv = levels(s, limit=100000)["items"]
    short = [x for x in lv if x["state"] in ("out", "low")]
    net: dict[str, int] = {}
    for x in lv:
        net[x["sku"]] = net.get(x["sku"], 0) + x["free"]
    blocked: dict[str, dict[str, Any]] = {}
    opps = s.exec(select(Opportunity).where(Opportunity.status.in_([st.value for st in OPEN_STATUSES]),
                                            Opportunity.in_holdout == False)).all()  # noqa: E712
    default_by_cat = {}
    for o in opps:
        for cat in o.categories:
            spec = C.CATEGORIES.get(cat)
            if not spec or spec.get("recurring"):
                continue
            if cat not in default_by_cat:
                p = default_sku(s, cat, spec["brands"][0])
                default_by_cat[cat] = p.sku if p else None
            sk = default_by_cat[cat]
            if sk and net.get(sk, 0) == 0:
                b = blocked.setdefault(sk, {"sku": sk, "category": cat, "label": spec["label"], "opportunities": 0, "value": 0.0})
                b["opportunities"] += 1
                b["value"] += o.est_value / max(1, len(o.categories))
    blocked_list = sorted(blocked.values(), key=lambda x: -x["value"])
    hubs: dict[str, dict[str, Any]] = {}
    for x in lv:  # state mix per hub, for the hub health chart
        h = hubs.setdefault(x["warehouse"], {"warehouse": x["warehouse"], "region": x["region"], "out": 0, "low": 0,
                                             "healthy": 0, "overstock": 0, "no_recent_demand": 0, "none": 0, "free_units": 0})
        h[x["state"]] += 1
        h["free_units"] += x["free"]
    return {"short": short[:limit], "short_total": len(short), "hubs": sorted(hubs.values(), key=lambda h: h["warehouse"]),
            "network_out_skus": sorted(k for k, v in net.items() if v == 0),
            "blocked": [{**b, "value": round(b["value"])} for b in blocked_list[:limit]],
            "blocked_value": round(sum(b["value"] for b in blocked_list)),
            "is_synthetic": any(x["is_synthetic"] for x in lv)}


def by_category(s: Session, live: pd.DataFrame | None, names: dict[int, str]) -> list[dict[str, Any]]:
    """Network-wide stock per category for the Ops Hub card (replaces the old seeded placeholder)."""
    df = _stock(s)
    if df.empty:
        return []
    prods = pd.DataFrame([p.model_dump() for p in s.exec(select(Product)).all()])[["sku", "category"]]
    df = df.merge(prods, on="sku")
    dem = _daily_demand(s).merge(prods, on="sku").groupby("category")["daily"].sum()
    out = []
    for cat, g in df.groupby("category"):
        spec = C.CATEGORIES[cat]
        free, daily = int(g["free"].sum()), float(dem.get(cat, 0.0))
        st, cover = _state(free, daily)
        targets = []
        if st == "overstock" and live is not None:
            sub = live[live["category"] == cat].nlargest(4, "p")
            targets = [{"id": int(t.account_id), "name": names.get(int(t.account_id), ""), "p": round(float(t.p), 3)}
                       for t in sub.itertuples()]
        out.append({"category": cat, "label": spec["label"], "division": spec["div"], "stock_units": free,
                    "days_cover": cover if cover is not None else 0, "state": st, "push_targets": targets,
                    "action": "Raise PO with brand" if st in ("low", "out") else
                              "Run clearance to likely buyers" if st == "overstock" else "—"})
    rank = {"out": 0, "low": 1, "overstock": 2}
    return sorted(out, key=lambda x: (rank.get(x["state"], 3), x["days_cover"]))
