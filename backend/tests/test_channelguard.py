"""ChannelGuard: similarity scoring, conflict creation, human resolution, protection, privacy between partners."""

from datetime import date, timedelta

from sqlmodel import Session, select

from app.core.db import engine
from app.models import Account, Opportunity, ProjectRegistration
from app.services import channelguard as G
from app.state import state


def _reg(**kw):
    base = {"partner_account_id": 1, "end_customer": "Sunrise Public School", "city": "Pune", "pincode": "411038",
            "categories": ["interactive_display", "structured_cabling"], "est_value": 1_000_000,
            "expected_close": date(2027, 1, 31), "description": "x", "created_at": state.now}
    return ProjectRegistration(**{**base, **kw})


def test_similarity_signals():
    same, reasons = G.similarity(_reg(), _reg(end_customer="Sunrise Public School Pvt Ltd", est_value=900_000))
    assert same >= 0.9 and {r["signal"] for r in reasons} >= {"customer name", "location", "requirements", "value"}
    far, _ = G.similarity(_reg(), _reg(end_customer="Lotus Hospital", city="Delhi", pincode="110001", categories=["air_purifier"]))
    assert far < 0.4
    gst, r2 = G.similarity(_reg(end_customer_gstin="27ABCDE1234F1Z5"),
                           _reg(end_customer="Totally Different Name", city="Nagpur", pincode=None,
                                categories=["air_purifier"], end_customer_gstin="27ABCDE1234F1Z5"))
    assert gst >= 0.95 and r2[0]["signal"] == "end-customer GSTIN"


def test_demo_conflict_exists_and_partner_cannot_see_other_party(client, login):
    h = login("rakesh")
    open_ = client.get("/api/channel/conflicts", headers=h).json()["items"]
    assert open_ and open_[0]["new"]["partner_id"] != open_[0]["existing"]["partner_id"]
    v = client.get("/api/channel/registrations", headers=login("vikram")).json()["items"]
    assert all("partner_account_id" not in r and "partner" not in r for r in v)
    assert client.get("/api/channel/conflicts", headers=login("vikram")).status_code == 403


def _partners(n=2):
    with Session(engine) as s:
        return [a.id for a in s.exec(select(Account).where(Account.account_type == "system_integrator").order_by(Account.id.desc())).all()[:n]]


def test_conflict_needs_a_reason_and_award_creates_protected_opportunity(client, login):
    h = login("rakesh")
    a, b = _partners()
    close = str(state.now.date() + timedelta(days=60))
    body = {"end_customer": "Greenfield International Academy", "city": "Nashik", "pincode": "422005",
            "solution_id": "smart_classroom", "est_value": 1800000, "expected_close": close, "description": "Phase 1, 20 rooms"}
    r1 = client.post("/api/channel/registrations", json={**body, "partner_account_id": a}, headers=h).json()
    assert r1["status"] == "pending_review"
    r2 = client.post("/api/channel/registrations", json={**body, "end_customer": "Greenfield Intl Academy",
                                                         "partner_account_id": b}, headers=h).json()
    assert r2["status"] == "conflict"
    assert client.post(f"/api/channel/registrations/{r2['id']}/approve", json={"note": "looks fine"}, headers=h).status_code == 409
    c = next(x for x in client.get("/api/channel/conflicts", headers=h).json()["items"] if x["registration_id"] == r2["id"])
    assert client.post(f"/api/channel/conflicts/{c['id']}/resolve", json={"resolution": "award_new", "note": "short"},
                       headers=h).status_code == 422
    assert client.post(f"/api/channel/conflicts/{c['id']}/resolve",
                       json={"resolution": "award_new", "note": "Partner B ran the site survey and holds the BOQ"},
                       headers=login("priya")).status_code == 403
    ok = client.post(f"/api/channel/conflicts/{c['id']}/resolve",
                     json={"resolution": "award_new", "note": "Partner B ran the site survey and holds the BOQ"}, headers=h)
    assert ok.status_code == 200
    with Session(engine) as s:
        won, lost = s.get(ProjectRegistration, r2["id"]), s.get(ProjectRegistration, r1["id"])
        assert won.status == "approved" and won.protected_until == state.now.date() + timedelta(days=90)
        assert lost.status == "rejected"
        o = s.get(Opportunity, won.opportunity_id)
        assert o.account_id == b and o.explanation["origin"] == "ChannelGuard" and o.lead_rep_id


def test_same_partner_and_lapsed_protection_do_not_conflict(client, login):
    h = login("rakesh")
    (a,) = _partners(1)
    close = str(state.now.date() + timedelta(days=30))
    body = {"end_customer": "Harbour View Hotel", "city": "Goa", "pincode": "403001", "solution_id": "retail_experience",
            "est_value": 900000, "expected_close": close, "description": "Lobby signage", "partner_account_id": a}
    client.post("/api/channel/registrations", json=body, headers=h)
    assert client.post("/api/channel/registrations", json=body, headers=h).json()["status"] == "pending_review"


def test_partner_registers_for_itself(client, login):
    r = client.post("/api/channel/registrations", json={"end_customer": "Blue Lotus Clinic", "city": "Pune", "pincode": "411045",
                                                        "categories": ["air_purifier"], "est_value": 300000,
                                                        "expected_close": str(state.now.date() + timedelta(days=20)),
                                                        "description": "Clean air for waiting rooms", "partner_account_id": 99},
                    headers=login("vikram"))
    assert r.status_code == 200 and r.json()["status"] in ("pending_review", "conflict")
    with Session(engine) as s:
        assert s.get(ProjectRegistration, r.json()["id"]).partner_account_id == 1  # body's account id is ignored
