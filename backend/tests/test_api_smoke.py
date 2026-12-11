"""The API starts on a freshly migrated database and the main role homes respond."""


def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_database_is_at_latest_migration(client):
    from alembic.script import ScriptDirectory
    from sqlalchemy import text

    from app.core.db import _alembic, engine

    with engine.connect() as conn:
        current = conn.execute(text("select version_num from alembic_version")).scalar_one()
        head = ScriptDirectory.from_config(_alembic(conn)).get_current_head()
    assert current == head


def test_auth_required(client):
    assert client.get("/api/opportunities").status_code == 401


def test_role_homes_respond(client, login):
    assert client.get("/api/dashboard/head", headers=login("rakesh")).status_code == 200
    assert client.get("/api/opportunities", headers=login("priya")).status_code == 200
    assert client.get("/api/data/unification", headers=login("neha")).status_code == 200
