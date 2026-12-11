"""Partner health 360 and the morning brief."""

from app.services.health360 import WEIGHTS


def test_health360_is_explainable_and_scoped(client, login):
    h = login("rakesh")
    d = client.get("/api/accounts/1/health360", headers=h).json()
    assert set(d["components"]) == set(WEIGHTS) and abs(sum(WEIGHTS.values()) - 1) < 1e-9
    expected = sum(WEIGHTS[k] * d["components"][k]["score"] for k in WEIGHTS)
    assert abs(d["score"] - expected) <= 1  # overall is the weighted mean of the shown components
    assert d["band"] in ("strong", "watch", "at risk") and all(0 <= c["score"] <= 100 for c in d["components"].values())
    assert client.get("/api/accounts/1/health360", headers=login("vikram")).status_code == 403
    assert client.get("/api/accounts/999999/health360", headers=h).status_code == 404


def test_brief_is_role_specific_and_diverse(client, login):
    for persona in ("rakesh", "priya", "meera", "neha"):
        d = client.get("/api/brief", headers=login(persona)).json()
        feats = [i["feature"] for i in d["items"]]
        assert len(feats) <= 3 and len(set(feats)) == len(feats)
        assert all(i["route"].startswith("/app/") and i["title"] for i in d["items"])
    meera = {i["feature"] for i in client.get("/api/brief", headers=login("meera")).json()["items"]}
    assert not meera & {"MarginLeak", "RebateIQ"}  # the architect cannot use those screens
