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


def test_weather_has_a_sky_per_region(client, login):
    d = client.get("/api/atlas/weather", headers=login("rakesh")).json()
    assert d["regions"] and all(r["sky"] in {"sunny", "partly", "rain", "storm"} for r in d["regions"])
    assert all(0 <= r["rain"] <= 1 for r in d["regions"])
    assert client.get("/api/atlas/weather", headers=login("vikram")).status_code == 403


def test_whatif_discount_trades_margin_for_revenue(client, login):
    h = login("rakesh")
    base = client.get("/api/atlas/whatif?discount=0", headers=h).json()
    more = client.get("/api/atlas/whatif?discount=0.1", headers=h).json()
    assert len(base["curve"]) == 16 and 0 <= base["sweet_spot"] <= 0.15
    assert more["scenario"]["revenue"] >= base["scenario"]["revenue"]
    assert more["scenario"]["breaches"] >= base["scenario"]["breaches"]
    assert client.get("/api/atlas/whatif?discount=0.5", headers=h).status_code == 422


def test_fading_excludes_gone_dark_partners(client, login):
    d = client.get("/api/atlas/fading?limit=10", headers=login("rakesh")).json()
    assert all(r["drop"] < 0.9 and len(r["spark"]) == 12 for r in d["items"])
    assert d["items"] == sorted(d["items"], key=lambda r: -r["score"])
    assert "gone_dark" in d


def test_competitor_radar_reads_notes(client, login):
    d = client.get("/api/atlas/competitors", headers=login("rakesh")).json()
    assert d["total"] and set(d["grid"]) <= set(d["total"])
    assert client.get("/api/atlas/competitors", headers=login("vikram")).status_code == 403
