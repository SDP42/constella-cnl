"""Configurable business rules and the entity change history.

Rule changes here are future-dated on purpose: they must not change today's values, which other tests rely on.
"""

from datetime import timedelta

from app.services import rules
from app.state import state


def test_defaults_are_seeded_unchanged(client, login):
    r = client.get("/api/rules", headers=login("rakesh"))
    assert r.status_code == 200
    by_key = {x["key"]: x for x in r.json()}
    assert set(by_key) == set(rules.DEFAULTS)
    for key, d in rules.DEFAULTS.items():
        assert by_key[key]["value"] == d["value"] == by_key[key]["default"]
        assert by_key[key]["current"]["source"] == "default"


def test_only_head_may_change_rules(client, login):
    body = {"value": 0.05, "note": "test"}
    assert client.post("/api/rules/dealdesk.head_max_discount", json=body, headers=login("priya")).status_code == 403
    assert client.post("/api/rules/dealdesk.head_max_discount", json=body, headers=login("neha")).status_code == 403
    assert client.get("/api/rules", headers=login("vikram")).status_code == 403  # partners never see commercial rules


def test_rule_values_are_validated(client, login):
    h = login("rakesh")
    assert client.post("/api/rules/dealdesk.head_max_discount", json={"value": 6, "note": "typo"}, headers=h).status_code == 422
    past = str(state.now.date() - timedelta(days=1))
    r = client.post("/api/rules/dealdesk.head_max_discount", json={"value": 0.05, "effective_from": past, "note": "backdated"}, headers=h)
    assert r.status_code == 422
    assert client.post("/api/rules/no.such.rule", json={"value": 0.1, "note": "unknown"}, headers=h).status_code == 404
    assert client.post("/api/rules/finance.freight_pct", json={"value": 0.01, "note": ""}, headers=h).status_code == 422


def test_future_version_closes_the_current_one_and_is_audited(client, login):
    h = login("rakesh")
    key, today = "finance.freight_pct", state.now.date()
    start = today + timedelta(days=30)
    r = client.post(f"/api/rules/{key}", json={"value": 0.015, "effective_from": str(start), "note": "carrier rate card"},
                    headers=h)
    assert r.status_code == 200, r.text
    assert r.json()["approved_by"].startswith("Rakesh")

    assert rules.get(key) == 0.012  # today: unchanged
    assert rules.get(key, on=start - timedelta(days=1)) == 0.012
    assert rules.get(key, on=start) == 0.015  # from the effective date on

    versions = next(x for x in client.get("/api/rules", headers=h).json() if x["key"] == key)["versions"]
    assert [v["value"] for v in versions] == [0.015, 0.012]  # newest first, old version kept
    assert versions[1]["effective_to"] == str(start)

    # a version may not start on or before the open one
    again = client.post(f"/api/rules/{key}", json={"value": 0.02, "effective_from": str(start), "note": "dup"}, headers=h)
    assert again.status_code == 409

    ev = client.get("/api/events", params={"entity": "business_rule", "entity_id": key}, headers=h).json()
    assert ev["total"] == 1
    item = ev["items"][0]
    assert item["action"] == "updated" and item["before"]["value"] == 0.012 and item["after"]["value"] == 0.015
    assert item["note"] == "carrier rate card"


def test_event_history_access_and_pagination(client, login):
    assert client.get("/api/events", headers=login("priya")).status_code == 403
    assert client.get("/api/events", headers=login("vikram")).status_code == 403
    r = client.get("/api/events", params={"limit": 1}, headers=login("neha"))
    assert r.status_code == 200
    page = r.json()
    assert set(page) == {"items", "total", "limit", "offset"} and len(page["items"]) <= 1


def test_deal_request_records_rules_in_force(client, login):
    h = login("rakesh")
    oid = client.get("/api/opportunities", headers=h).json()
    oid = (oid["items"] if isinstance(oid, dict) else oid)[0]["id"]
    r = client.post("/api/dealdesk/requests", json={"opportunity_id": oid, "discount_pct": 0.05, "reason": "competitive bid"},
                    headers=h)
    assert r.status_code == 200, r.text
    rid = r.json()["id"]
    ev = client.get("/api/events", params={"entity": "deal_request", "entity_id": rid}, headers=h).json()["items"]
    created = next(e for e in ev if e["action"] == "created")
    assert created["after"]["rules"]["dealdesk.head_max_discount"] == 0.06
