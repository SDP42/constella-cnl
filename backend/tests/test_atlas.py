"""Atlas: revenue river and partner DNA."""


def test_river_flows_sum_and_partner_is_blocked(client, login):
    r = client.get("/api/atlas/river", headers=login("rakesh")).json()
    assert r["flows"] and all(f["amount"] >= 0 for f in r["flows"])
    assert set(r["divisions"]) >= {"EB", "HON"}
    assert client.get("/api/atlas/river", headers=login("vikram")).status_code == 403


def test_rep_river_is_scoped_to_territory(client, login):
    head = sum(f["amount"] for f in client.get("/api/atlas/river", headers=login("rakesh")).json()["flows"])
    rep = sum(f["amount"] for f in client.get("/api/atlas/river", headers=login("priya")).json()["flows"])
    assert 0 < rep < head


def test_dna_shape_and_scope(client, login):
    r = client.get("/api/atlas/dna/1", headers=login("rakesh"))
    assert r.status_code == 200, r.text
    d = r.json()
    assert len(d["months"]) == 12 and d["genes"]
    assert all(not g["has"] for g in d["missing"])
    assert client.get("/api/atlas/dna/1", headers=login("vikram")).status_code == 403  # partners stay in their workspace


def test_sky_timeline_is_twelve_months_per_partner(client, login):
    d = client.get("/api/atlas/sky-timeline", headers=login("rakesh")).json()
    assert len(d["months"]) == 12 and d["series"]
    assert all(len(v) == 12 for v in d["series"].values())
    assert client.get("/api/atlas/sky-timeline", headers=login("vikram")).status_code == 403
