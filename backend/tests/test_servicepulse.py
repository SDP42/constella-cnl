"""ServicePulse: warranty basis, AMC and replacement candidates, opportunity creation, tickets and scope."""

from datetime import date, timedelta

from sqlmodel import Session, select

from app.core.db import engine
from app.models import InstalledAsset, Opportunity
from app.services import servicepulse as SP
from app.state import state


def test_warranty_is_recorded_or_labelled_estimate():
    a = InstalledAsset(account_id=1, sku="X", category="surveillance", installed_on=date(2026, 1, 15), qty=1)
    assert SP.warranty(a) == (date(2027, 1, 15), "estimated")  # 12-month standard term rule
    a.warranty_end = date(2028, 6, 30)
    assert SP.warranty(a) == (date(2028, 6, 30), "recorded")


def test_amc_candidate_value_and_reasons(client):
    with Session(engine) as s:
        rows = SP.candidates(s, kind="amc")
    assert rows, "the synthetic installed base should yield AMC candidates"
    from app.data import catalog as C

    r = rows[0]
    plan = C.CATEGORIES[r["plan"]]
    assert r["annual_value"] == round(r["units"] * plan["price"] * 12 / plan["recurring"])
    assert r["expected_gp"] == round(r["annual_value"] * plan["margin"] * r["probability"])
    assert any("ESTIMATED" in x for x in r["reasons"])  # synthetic assets carry no recorded warranty date


def test_covered_partners_are_not_offered_amc(client):
    with Session(engine) as s:
        covered = SP._covered(s, None)
        rows = SP.candidates(s, kind="amc")
    assert not any((r["account_id"], r["plan"]) in covered for r in rows)


def test_candidate_becomes_one_routed_opportunity(client, login):
    h = login("rakesh")
    c = client.get("/api/service/candidates", params={"kind": "amc", "limit": 1}, headers=h).json()["items"][0]
    r = client.post("/api/service/candidates/opportunity", json={"account_id": c["account_id"], "key": c["key"]}, headers=h)
    assert r.status_code == 200, r.text
    o = r.json()
    assert o["kind"] == "recurring" and o["status"] == "assigned" and o["lead_rep"]
    again = client.post("/api/service/candidates/opportunity", json={"account_id": c["account_id"], "key": c["key"]}, headers=h)
    assert again.status_code == 409
    with Session(engine) as s:
        row = s.get(Opportunity, o["id"])
        assert row.explanation["origin"] == "ServicePulse" and row.due_by is not None


def test_tickets_flow_and_partner_scope(client, login):
    with Session(engine) as s:
        own = s.exec(select(InstalledAsset).where(InstalledAsset.account_id == 1)).first()
        other = s.exec(select(InstalledAsset).where(InstalledAsset.account_id != 1)).first()
    v = login("vikram")  # partner, account 1
    t = client.post("/api/service/tickets", json={"asset_id": own.id, "category": "fault", "severity": "high",
                                                  "summary": "Panel 3 flickers after an hour"}, headers=v)
    assert t.status_code == 200, t.text
    assert client.post("/api/service/tickets", json={"asset_id": other.id, "category": "fault",
                                                     "summary": "not my asset at all"}, headers=v).status_code == 403
    assert all(x["account_id"] == 1 for x in client.get("/api/service/tickets", headers=v).json()["items"])
    assert client.get("/api/service/summary", headers=v).status_code == 403
    tid = t.json()["id"]
    assert client.patch(f"/api/service/tickets/{tid}", json={"status": "resolved"}, headers=v).status_code == 403
    h = login("rakesh")
    assert client.patch(f"/api/service/tickets/{tid}", json={"status": "resolved"}, headers=h).status_code == 422
    ok = client.patch(f"/api/service/tickets/{tid}", json={"status": "resolved", "resolution": "Replaced HDMI board"}, headers=h)
    assert ok.status_code == 200 and ok.json()["closed_at"]


def test_old_open_ticket_is_flagged_overdue(client, login):
    from app.models import ServiceTicket

    with Session(engine) as s:
        rows = SP.candidates(s)
        c = rows[0]
        s.add(ServiceTicket(asset_id=c["asset_ids"][0], account_id=c["account_id"], category="complaint", summary="Old issue",
                            opened_at=state.now - timedelta(days=20), created_at=state.now))
        s.commit()
        again = next(x for x in SP.candidates(s, {c["account_id"]}) if x["key"] == c["key"])
    assert again["overdue_tickets"] >= 1 and any("overdue" in r for r in again["reasons"])


def test_rep_sees_only_territory(client, login):
    items = client.get("/api/service/candidates", params={"limit": 500}, headers=login("priya")).json()["items"]
    regions = {x["region"] for x in items}
    assert regions <= {"West"}  # Priya covers EB West (plus any accounts she owns)
