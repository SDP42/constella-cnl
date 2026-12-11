"""RebateIQ: slab maths, quarters, claim validation, duplicates, approvals, reminders and scope."""

from datetime import date

import pytest

from app.services import rebateiq as R

SLABS = [[300000, 0.02], [800000, 0.035], [1500000, 0.05]]


@pytest.mark.parametrize(("turnover", "expected"), [
    (100000, (0.0, 300000, 0.02)), (300000, (0.02, 800000, 0.035)), (900000, (0.035, 1500000, 0.05)), (2e6, (0.05, None, None)),
])
def test_slab_for(turnover, expected):
    assert R.slab_for(SLABS, turnover) == expected


def test_quarters():
    assert R.quarter_of(date(2026, 11, 25)) == (date(2026, 10, 1), date(2026, 12, 31))
    assert R.previous_quarter(date(2026, 10, 1)) == (date(2026, 7, 1), date(2026, 9, 30))
    assert R.quarter_of(date(2026, 3, 31)) == (date(2026, 1, 1), date(2026, 3, 31))


def test_schemes_live_in_tables_and_feed_slab_alerts(client, login):
    h = login("rakesh")
    body = client.get("/api/rebates/schemes", headers=h).json()
    ids = {sc["id"] for sc in body["schemes"]}
    assert "hon_q3" in ids and all(sc["is_synthetic"] for sc in body["schemes"])
    assert all(r["method"] == "before/after (not causal)" for r in body["roi"])
    assert client.get("/api/schemes/progress", headers=h).status_code == 200  # existing alerts still work from tables


def _one_missed(client, h):
    rows = client.get("/api/rebates/missed", params={"limit": 1000}, headers=h).json()["items"]
    assert rows, "the synthetic world should contain eligible unclaimed quarters"
    return rows[0]


def test_claim_validation_duplicate_and_approval(client, login):
    h = login("rakesh")
    m = _one_missed(client, h)
    over = {"scheme_id": m["scheme_id"], "account_id": m["account_id"], "period_start": m["period_start"],
            "amount": m["accrued"] * 1.5}
    r = client.post("/api/rebates/claims", json=over, headers=h)
    assert r.status_code == 200, r.text
    c = r.json()
    assert c["validation"] == "over_claim" and c["amount_validated"] == m["accrued"] and c["status"] == "submitted"
    assert client.post("/api/rebates/claims", json=over, headers=h).status_code == 409  # duplicate
    assert client.post(f"/api/rebates/claims/{c['id']}/pay", json={}, headers=h).status_code == 409  # not approved yet
    ok = client.post(f"/api/rebates/claims/{c['id']}/approve", json={}, headers=h).json()
    assert ok["status"] == "approved" and ok["approved_amount"] == m["accrued"]  # capped at the validated amount
    paid = client.post(f"/api/rebates/claims/{c['id']}/pay", json={}, headers=h).json()
    assert paid["status"] == "paid" and paid["paid_at"]
    left = {(x["scheme_id"], x["account_id"], x["period_start"])
            for x in client.get("/api/rebates/missed", params={"limit": 1000}, headers=h).json()["items"]}
    assert (m["scheme_id"], m["account_id"], m["period_start"]) not in left


def test_running_quarter_cannot_be_claimed(client, login):
    r = client.post("/api/rebates/claims", json={"scheme_id": "hon_q3", "account_id": 1, "period_start": "2026-10-01",
                                                 "amount": 1000}, headers=login("rakesh"))
    assert r.status_code == 422


def test_reject_needs_reason_and_only_head_decides(client, login):
    h = login("rakesh")
    m = _one_missed(client, h)
    c = client.post("/api/rebates/claims", json={"scheme_id": m["scheme_id"], "account_id": m["account_id"],
                                                 "period_start": m["period_start"], "amount": m["accrued"]}, headers=h).json()
    assert c["validation"] == "matches"
    assert client.post(f"/api/rebates/claims/{c['id']}/approve", json={}, headers=login("priya")).status_code == 403
    assert client.post(f"/api/rebates/claims/{c['id']}/reject", json={}, headers=h).status_code == 422
    assert client.post(f"/api/rebates/claims/{c['id']}/reject", json={"note": "scheme terms not met"}, headers=h).json()["status"] == "rejected"


def test_reminder_goes_to_outbox(client, login):
    h = login("rakesh")
    m = _one_missed(client, h)
    r = client.post("/api/rebates/missed/remind", json={k: m[k] for k in ("scheme_id", "account_id", "period_start")}, headers=h)
    assert r.status_code == 200 and str(m["accrued"]) in r.json()["body"].replace(",", "")


def test_partner_sees_and_claims_only_own(client, login):
    v = login("vikram")
    mine = client.get("/api/rebates/mine", headers=v)
    assert mine.status_code == 200
    assert all(x["account_id"] == 1 for x in mine.json()["running"] + mine.json()["unclaimed"])
    assert client.get("/api/rebates/missed", headers=v).status_code == 403
    assert all(x["account_id"] == 1 for x in client.get("/api/rebates/claims", headers=v).json()["items"])
