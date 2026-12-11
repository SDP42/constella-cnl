"""Arena instruments: negotiation, butterfly, autopsy, briefing."""


def test_negotiation_opens_bargains_and_reveals(client, login):
    h = login("rakesh")
    deals = client.get("/api/arena/negotiate", headers=h).json()
    assert deals
    oid = deals[0]["id"]
    first = client.post(f"/api/arena/negotiate/{oid}", json={"moves": []}, headers=h).json()
    assert first["status"] == "open" and first["line"] and first["round"] == 0
    rich = client.post(f"/api/arena/negotiate/{oid}", json={"moves": [{"discount": 0.12, "credit_days": 30, "amc": True, "express": True}]}, headers=h).json()
    assert rich["status"] == "deal" and 0 <= rich["reveal"]["score"] <= 100
    stingy = client.post(f"/api/arena/negotiate/{oid}", json={"moves": [{"discount": 0}] * 8}, headers=h).json()
    assert stingy["status"] == "walked" and stingy["reveal"]["score"] == 0
    assert client.post(f"/api/arena/negotiate/{oid}", json={"moves": []}, headers=login("vikram")).status_code == 403


def test_butterfly_levers(client, login):
    h = login("rakesh")
    o = client.get("/api/arena/butterfly/options", headers=h).json()
    cut = client.get(f"/api/arena/butterfly?lever=credit_cut&target={o['accounts'][0]['id']}&size=0.3", headers=h).json()
    assert cut["nodes"][0]["kind"] == "decision" and len(cut["timeline"]) == 19
    small = client.get(f"/api/arena/butterfly?lever=price_rise&target={o['divisions'][0]}&size=0.02", headers=h).json()["net"]
    big = client.get(f"/api/arena/butterfly?lever=price_rise&target={o['divisions'][0]}&size=0.08", headers=h).json()["net"]
    assert big < small  # pushing price too far backfires
    assert client.get("/api/arena/butterfly?lever=rep_leaves&target=2", headers=login("priya")).status_code == 403


def test_autopsy_rebuilds_a_lost_deal(client, login):
    h = login("rakesh")
    lost = client.get("/api/arena/autopsy", headers=h).json()
    assert lost
    d = client.get(f"/api/arena/autopsy/{lost[0]['id']}", headers=h).json()
    assert d["timeline"][-1]["kind"] == "lost" and d["timeline"][-1]["p"] == 0
    assert d["without"] >= d["last"]


def test_briefing_per_seat(client, login):
    for who in ("rakesh", "priya", "neha", "meera"):
        b = client.get("/api/arena/briefing", headers=login(who)).json()
        assert b["name"] and len(b["actions"]) <= 3 and b["script"].startswith(b["hello"])
