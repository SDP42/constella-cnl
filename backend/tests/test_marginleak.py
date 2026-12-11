"""MarginLeak: arithmetic, reason codes, wording, scope and reviewer outcomes."""

from sqlmodel import Session, or_, select

from app.core.db import engine
from app.models import Account, SalesRep


def test_exceptions_have_consistent_maths_and_reasons(client, login):
    d = client.get("/api/margin/exceptions", params={"limit": 500}, headers=login("rakesh")).json()
    assert d["is_synthetic"] and "investigation" in d["label"] and "fraud" not in str(d).lower()
    assert d["items"], "synthetic discounts should produce some exceptions"
    for x in d["items"][:50]:
        assert x["leak"] == x["expected_gp"] - x["realised_gp"] or abs(x["leak"] - (x["expected_gp"] - x["realised_gp"])) <= 1
        assert x["leak"] >= d["rules"]["min_leak"]
        codes = {r["code"] for r in x["reasons"]}
        assert codes - {"unclaimed_rebate"}, "an exception needs a margin reason, not only a rebate hint"
        if "below_margin_floor" in codes:
            assert x["realised_gp_pct"] < d["rules"]["margin_floor"]
    assert set(d["by_reason"]) <= {"discount_above_rep_limit", "discount_above_head_limit", "below_margin_floor", "unclaimed_rebate"}


def test_reason_filter(client, login):
    r = client.get("/api/margin/exceptions", params={"reason": "below_margin_floor"}, headers=login("rakesh")).json()
    assert all(any(c["code"] == "below_margin_floor" for c in x["reasons"]) for x in r["items"])


def test_rep_is_scoped_and_cannot_review(client, login):
    h = login("priya")
    d = client.get("/api/margin/exceptions", params={"limit": 500}, headers=h).json()
    with Session(engine) as s:
        rep = s.exec(select(SalesRep).where(SalesRep.persona_key == "priya")).one()
        allowed = set(s.exec(select(Account.id).where(or_(Account.region == rep.region, Account.owner_rep_id == rep.id))).all())
    assert d["items"] and all(x["account_id"] in allowed for x in d["items"])
    if d["items"]:
        r = client.post("/api/margin/exceptions/review", json={"key": d["items"][0]["key"], "outcome": "explained",
                                                               "note": "project pricing"}, headers=h)
        assert r.status_code == 403
    assert client.get("/api/margin/exceptions", headers=login("vikram")).status_code == 403
    assert client.get("/api/margin/exceptions", headers=login("meera")).status_code == 403


def test_review_records_outcome(client, login):
    h = login("rakesh")
    x = client.get("/api/margin/exceptions", params={"unreviewed": True}, headers=h).json()["items"][0]
    assert client.post("/api/margin/exceptions/review", json={"key": x["key"], "outcome": "maybe", "note": "hmm hmm"},
                       headers=h).status_code == 422
    r = client.post("/api/margin/exceptions/review", json={"key": x["key"], "outcome": "explained",
                                                           "note": "Approved project price, DR on file"}, headers=h)
    assert r.status_code == 200 and r.json()["outcome"] == "explained"
    left = client.get("/api/margin/exceptions", params={"unreviewed": True, "limit": 500}, headers=h).json()["items"]
    assert x["key"] not in {y["key"] for y in left}
    assert client.post("/api/margin/exceptions/review", json={"key": "999999:x:y", "outcome": "explained",
                                                              "note": "nothing here"}, headers=h).status_code == 404
