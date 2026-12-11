"""Partner and rep data scoping.

Partners are external, so they are denied by default: only the partner workspace endpoints answer, and those return
the partner's own rows. Reps see only their territory, also when they ask for one record by id.
"""

import pytest

INTERNAL = [
    "/api/reps", "/api/team/overview", "/api/growth/overview", "/api/growth/rfm", "/api/ops/overview",
    "/api/trust/overview", "/api/annuity/ledger", "/api/signals/feed", "/api/geo/territory", "/api/proof/scorecard",
    "/api/automation/rules", "/api/automation/jobs", "/api/dealdesk/requests", "/api/credit/scores", "/api/brands",
    "/api/work/beat", "/api/feedback/summary", "/api/learn/status", "/api/rules", "/api/events",
]


@pytest.mark.parametrize("path", INTERNAL)
def test_partner_is_denied_internal_reads(client, login, path):
    assert client.get(path, headers=login("vikram")).status_code == 403


def test_partner_sees_only_own_account_and_opportunities(client, login):
    h = login("vikram")
    me = client.get("/api/auth/me", headers=h).json()
    own = me.get("account_id") or me.get("user", {}).get("account_id")
    accs = client.get("/api/accounts", headers=h)
    assert accs.status_code == 200
    body = accs.json()
    items = body["items"] if isinstance(body, dict) else body
    assert items and {a["id"] for a in items} == {own}

    opps = client.get("/api/opportunities", headers=h).json()["items"]
    assert all(o["account"]["id"] == own for o in opps)
    assert client.get(f"/api/accounts/{own + 1}", headers=h).status_code in (403, 404)


def test_partner_outbox_holds_only_messages_to_the_partner(client, login):
    h = login("vikram")
    name = client.get("/api/auth/me", headers=h).json()["name"]
    rows = client.get("/api/automation/outbox", headers=h).json()
    assert all(r["to"] == name for r in rows)


def _foreign_opportunity(client, login, persona):
    """An opportunity the persona cannot see, found through the head's unrestricted list."""
    visible = {o["id"] for o in client.get("/api/opportunities", params={"limit": 1000, "include_holdout": True}, headers=login(persona)).json()["items"]}
    every = client.get("/api/opportunities", params={"limit": 1000, "include_holdout": True}, headers=login("rakesh")).json()["items"]
    return next(o["id"] for o in every if o["id"] not in visible)


@pytest.mark.parametrize("persona", ["vikram", "priya"])
@pytest.mark.parametrize("suffix", ["", "/shape", "/pitch"])
def test_single_record_reads_respect_scope(client, login, persona, suffix):
    oid = _foreign_opportunity(client, login, persona)
    assert client.get(f"/api/opportunities/{oid}{suffix}", headers=login(persona)).status_code == 403


def test_feedback_on_foreign_opportunity_is_refused(client, login):
    oid = _foreign_opportunity(client, login, "priya")
    r = client.post(f"/api/opportunities/{oid}/feedback", json={"useful": True}, headers=login("priya"))
    assert r.status_code == 403


def test_copilot_account_search_is_scoped(client, login):
    from sqlmodel import Session

    from app.agent.tools import run_tool
    from app.core.db import engine
    from app.core.security import Principal

    partner = Principal(sub="partner:1", name="Vikram", role="partner", rep_id=None, region=None, account_id=1)
    with Session(engine) as s:
        res = run_tool("search_accounts", {"query": ""}, s, partner)
    assert [r["id"] for r in res["results"]] == [1]
