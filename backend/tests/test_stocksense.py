"""StockSense: availability, validated substitutes, BOM feasibility and permissions."""

from datetime import timedelta

from sqlmodel import Session, select

from app.core.db import engine
from app.models import Account, SkuCompatibility, StockLevel, Transaction
from app.services import stock as S
from app.state import state


def _set_stock(s, sku, free_by_wh, inbound=None):
    for row in s.exec(select(StockLevel).where(StockLevel.sku == sku)).all():
        row.on_hand, row.reserved = free_by_wh.get(row.warehouse_code, 0), 0
        row.inbound, row.inbound_eta = (inbound or {}).get(row.warehouse_code, (0, None))
        s.add(row)
    s.commit()


def test_demo_seed_is_labelled(client):
    with Session(engine) as s:
        rows = s.exec(select(StockLevel)).all()
        pairs = s.exec(select(SkuCompatibility)).all()
    assert rows and all(r.is_synthetic and r.source == "synthetic_demo" for r in rows)
    assert pairs and all(p.is_synthetic for p in pairs)


def test_availability_regional_transfer_short(client):
    sku = "SURV-INF-01"
    with Session(engine) as s:
        _set_stock(s, sku, {"WH-MUM": 5, "WH-DEL": 20})
        assert S.availability(s, sku, 4, "West")["status"] == "in_region"
        t = S.availability(s, sku, 15, "West")
        assert t["status"] == "transfer" and t["ready_by"] == state.now.date() + timedelta(days=3)
        sh = S.availability(s, sku, 40, "West")
        assert sh["status"] == "short" and sh["short_by"] == 15 and sh["ready_by"] is None  # no dated inbound: unknown

        eta = state.now.date() + timedelta(days=12)
        _set_stock(s, sku, {"WH-MUM": 5, "WH-DEL": 20}, inbound={"WH-KOL": (30, eta)})
        assert S.availability(s, sku, 40, "West")["ready_by"] == eta


def test_substitutes_come_only_from_validated_pairs(client):
    with Session(engine) as s:
        subs = S.substitutes(s, "SURV-INF-01", 1, "West")
        recorded = {c.substitute_sku for c in s.exec(select(SkuCompatibility).where(SkuCompatibility.sku == "SURV-INF-01")).all()}
    assert {x["sku"] for x in subs} == recorded
    # Infinova is the only surveillance brand: only the tier ladder (Essential, Max) qualifies, no cross-brand guess
    assert recorded == {"SURV-INF-00", "SURV-INF-02"}


def test_bom_swaps_short_line_for_feasible_substitute(client, login):
    with Session(engine) as s:
        _set_stock(s, "INTE-VIE-01", {})  # interactive display Pro: none anywhere
        _set_stock(s, "INTE-SAM-11", {"WH-MUM": 500, "WH-DEL": 500, "WH-BLR": 500, "WH-KOL": 500})
        # a partner that has never bought interactive displays, so the line is included in the BOM
        owners = set(s.exec(select(Transaction.account_id).where(Transaction.category == "interactive_display")).all())
        aid = next(a.id for a in s.exec(select(Account)).all() if a.id not in owners)
    h = login("meera")
    r = client.post("/api/solutions/compose", json={"account_id": aid, "solution_id": "smart_classroom"}, headers=h)
    assert r.status_code == 200, r.text
    body = r.json()
    disp = next(ln for ln in body["lines"] if ln["category"] == "interactive_display")
    assert disp["include"] and disp["sku"] == "INTE-VIE-01"
    assert disp["availability"]["status"] == "short"
    assert disp["substitute"]["sku"] == "INTE-SAM-11" and disp["substitute"]["relation"] == "equivalent"
    alt = body["stock"]["alternative"]
    swap = next(x for x in alt["swaps"] if x["category"] == "interactive_display")
    assert swap["to_sku"] == "INTE-SAM-11" and swap["amount_after"] == round(swap["qty"] * disp["substitute"]["unit_price"])
    assert body["stock"]["feasibility"]["status"] in ("ready_with_substitutes", "blocked")
    assert "interactive" in " ".join(body["stock"]["feasibility"]["short_lines"]).lower()
    assert body["totals"]["hardware"] > 0  # existing totals are unchanged in shape


def test_steward_validates_pairs_others_cannot(client, login):
    body = {"sku": "SURV-INF-00", "substitute_sku": "SURV-INF-02", "relation": "upgrade", "note": "spec sheet check"}
    assert client.post("/api/stock/compatibility", json=body, headers=login("priya")).status_code == 403
    # Essential -> Max skips a tier, so the demo rule did not record it; a steward may, once
    assert client.post("/api/stock/compatibility", json=body, headers=login("neha")).status_code == 200
    assert client.post("/api/stock/compatibility", json=body, headers=login("neha")).status_code == 409
    cross = {"sku": "SURV-INF-00", "substitute_sku": "FIRE-RAV-00", "relation": "equivalent", "note": "wrong category"}
    assert client.post("/api/stock/compatibility", json=cross, headers=login("neha")).status_code == 422


def test_stock_reads_scoped(client, login):
    assert client.get("/api/stock/levels", headers=login("vikram")).status_code == 403
    r = client.get("/api/stock/levels", params={"state": "low", "limit": 5}, headers=login("priya"))
    assert r.status_code == 200 and all(x["state"] == "low" for x in r.json()["items"])
    sh = client.get("/api/stock/shortages", headers=login("rakesh")).json()
    assert sh["is_synthetic"] is True
