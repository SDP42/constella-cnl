"""Impact twin: levers match their source screens, scope applies, partners are blocked."""


def test_levers_match_sources(client, login):
    h = login("rakesh")
    d = client.get("/api/impact", headers=h).json()
    by = {x["key"]: x for x in d["levers"]}
    assert set(by) == {"amc", "replace", "rebates", "margin", "stock", "channel"}
    assert by["margin"]["value"] == client.get("/api/margin/exceptions", headers=h).json()["totals"]["leak"]
    assert by["rebates"]["value"] == client.get("/api/rebates/missed", headers=h).json()["unclaimed_total"]
    assert by["rebates"]["partner_side"] is True  # partner money, never added to CNL revenue
    assert d["is_synthetic"] and "not realised" in d["label"]
    assert all(c["lat"] and c["lng"] and c["total"] >= 0 for c in d["cities"])
    assert len(d["hubs"]) == 4 and all(0 <= hb["healthy_share"] <= 1 for hb in d["hubs"])


def test_rep_scope_and_partner_block(client, login):
    full = client.get("/api/impact", headers=login("rakesh")).json()
    rep = client.get("/api/impact", headers=login("priya")).json()
    f = {x["key"]: x["value"] for x in full["levers"]}
    r = {x["key"]: x["value"] for x in rep["levers"]}
    assert all(r[k] <= f[k] for k in ("amc", "rebates", "margin"))
    assert client.get("/api/impact", headers=login("vikram")).status_code == 403
