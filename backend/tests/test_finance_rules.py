"""Business rules in services/finance.py: the price waterfall and the deal-desk approval matrix.

These pin today's behaviour so that moving the thresholds into configurable rules cannot change them by accident.
"""

from datetime import date

import pandas as pd
import pytest

from app.services import finance as F


def test_waterfall_adds_up_to_pocket_margin():
    w = F.waterfall(list_value=1_000_000, margin_pct=0.12, discount_pct=0.04, scheme_rebate_pct=0.01, credit_days=45)
    steps = {s["step"]: s["value"] for s in w["steps"]}
    assert steps["List gross margin"] == 120_000
    assert steps["Discount"] == -40_000
    assert steps["Brand scheme rebate"] == 10_000
    assert steps["Freight & handling"] == -12_000  # 1.2% freight assumption
    # cost of credit = net value x 12% a year x 45/365
    assert steps["Cost of credit"] == round(-960_000 * 0.12 * 45 / 365)
    assert w["pocket_margin"] == pytest.approx(sum(steps.values()), abs=2)
    assert w["pocket_pct"] == pytest.approx(w["pocket_margin"] / 1_000_000, abs=1e-4)


@pytest.mark.parametrize(
    ("discount", "pocket", "expected"),
    [
        (0.02, 0.06, ("rep", True)),  # small discount, healthy margin: auto-approved
        (0.03, 0.06, ("rep", True)),  # boundary is inclusive
        (0.05, 0.06, ("head", False)),
        (0.06, 0.06, ("head", False)),
        (0.08, 0.06, ("cfo", False)),
        (0.01, 0.02, ("cfo", False)),  # below the 2.5% pocket floor: always the CFO, whatever the discount
    ],
)
def test_approval_matrix(discount, pocket, expected):
    assert F.approval_for(discount, pocket) == expected


def test_scheme_progress_finds_partner_near_next_slab():
    now = date(2026, 11, 25)
    products = pd.DataFrame([{"sku": "AP-1", "brand": "Honeywell"}])
    # Honeywell scheme slabs: 3L @2%, 8L @3.5%, 15L @5%. 6.5L puts the partner 1.5L short of the 8L slab
    tx = pd.DataFrame([{"account_id": 7, "sku": "AP-1", "amount": 650_000, "tx_date": date(2026, 11, 1)}])
    rows = [r for r in F.scheme_progress(tx, products, None, now) if r["scheme_id"] == "hon_q3"]
    assert len(rows) == 1
    r = rows[0]
    assert (r["current_rebate"], r["next_slab"], r["next_rebate"], r["gap"]) == (0.02, 800_000, 0.035, 150_000)
    assert r["rebate_gain"] == round(800_000 * 0.035 - 650_000 * 0.02)


def test_scheme_progress_ignores_old_and_far_away_turnover():
    now = date(2026, 11, 25)
    products = pd.DataFrame([{"sku": "AP-1", "brand": "Honeywell"}])
    tx = pd.DataFrame([
        {"account_id": 1, "sku": "AP-1", "amount": 650_000, "tx_date": date(2026, 5, 1)},  # outside the 90-day window
        {"account_id": 2, "sku": "AP-1", "amount": 50_000, "tx_date": date(2026, 11, 1)},  # gap > 60% of the slab
    ])
    assert [r for r in F.scheme_progress(tx, products, None, now) if r["scheme_id"] == "hon_q3"] == []
