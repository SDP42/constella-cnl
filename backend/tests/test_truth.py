"""Ground truth: public CNL facts, their sources, the connector registry and the real-company resolver."""

from app.data import public_record as R


def test_every_fact_points_at_a_known_source():
    for e in R.ENTITIES:
        assert e["events"], e["id"]
        for ev in e["events"]:
            assert ev["src"] in R.SOURCES, (e["id"], ev["src"])
    for f in R.PROFILE["facts"]:
        assert f["src"] in R.SOURCES
    assert all(s["url"].startswith("https://") for s in R.SOURCES.values())


def test_reported_segments_add_up_to_reported_revenue():
    q = R.FINANCIALS["quarters"]
    q1 = sum(q[k][-1] for k in ("EB", "FMSG", "FMCT", "FMEG"))
    assert abs(q1 - R.FINANCIALS["q1fy26"]["revenue_ops"]) < 0.05
    fy25 = sum(R.FINANCIALS["segments"]["FY25"].values())
    assert abs(fy25 - R.FINANCIALS["fy25"]["revenue_ops"]) < 0.05


def test_overview_calibrates_against_the_synthetic_network(client, login):
    r = client.get("/api/truth/overview", headers=login("rakesh")).json()
    rows = {c["segment"]: c for c in r["calibration"]["rows"]}
    assert set(rows) == {"EB", "FMSG", "FMCT"}
    assert abs(sum(c["reported"] for c in rows.values()) - 1) < 0.01
    assert r["entities"]["disclosed_order_book_cr"] >= 3194.83
    assert client.get("/api/truth/overview", headers=login("vikram")).status_code == 403  # partners never see it


def test_entity_detail_prices_plays_as_hypotheses(client, login):
    h = login("rakesh")
    ids = [e["id"] for e in client.get("/api/truth/entities", headers=h).json()]
    assert ids[0] in ("bsnl", "fci") and "honeywell" in ids
    d = client.get("/api/truth/entities/bsnl", headers=h).json()
    assert d["headline_value_cr"] == 3194.83
    assert all(p["provenance"] == "hypothesis" and p["three_year"] > 0 for p in d["plays"])
    assert all(r["decision"] == "auto-match" for r in d["resolution"])
    assert {l["id"] for l in d["lineage"]} >= {"exchange", "einvoice"}
    assert client.get("/api/truth/entities/nope", headers=h).status_code == 404


def test_resolver_folds_acronyms_and_refuses_generic_overlaps(client, login):
    h = login("rakesh")

    def res(name: str) -> dict:
        return client.post("/api/truth/resolve", headers=h, json={"name": name}).json()

    assert res("B.S.N.L. Odisha Circle")["entity"] == "bsnl"
    assert res("food corp of india depot")["entity"] == "fci"
    assert res("RELIANCE DIGITAL RETAIL")["decision"] == "auto-match"
    assert res("Navkar Digital Solutions")["decision"] == "new entity"  # sharing 'digital' is not identity


def test_connector_sync_logs_every_step(client, login):
    h = login("rakesh")
    c = client.get("/api/truth/connectors", headers=h).json()
    assert c["counts"]["mandated"] >= 1 and c["counts"]["assumed"] >= 1
    run = client.post("/api/truth/sync/einvoice", headers=h).json()
    assert [s["step"] for s in run["steps"]] == ["fetch", "parse", "map", "resolve", "upsert"]
    assert client.get("/api/truth/connectors", headers=h).json()["recent_runs"][0]["id"] == run["id"]
    assert client.post("/api/truth/sync/nope", headers=h).status_code == 404
