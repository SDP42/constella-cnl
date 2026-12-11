"""Connect: ERP export import, WhatsApp webhook and CRM notes."""


def test_sources_lists_erps_and_channels_staff_only(client, login):
    r = client.get("/api/connect/sources", headers=login("rakesh")).json()
    assert {e["id"] for e in r["erp"]} >= {"sap_b1", "tally"}
    assert r["golden"]["raw_records"] >= r["golden"]["accounts"] > 0
    assert client.get("/api/connect/sources", headers=login("vikram")).status_code == 403


def test_erp_sample_round_trips_and_only_steward_commits(client, login):
    h = login("rakesh")
    csv = client.get("/api/connect/sample/tally", headers=h).json()["csv"]
    assert csv.startswith("Ledger Name,GSTIN/UIN")
    r = client.post("/api/connect/erp/preview", headers=h, json={"system": "tally", "csv": csv}).json()
    assert r["mapping"]["raw_name"] == "Ledger Name" and r["mapping"]["raw_gstin"] == "GSTIN/UIN"
    assert r["matched"] >= r["rows"] * 0.7  # rows built from real raw records resolve back
    planted = next(x for x in r["items"] if x["raw_name"].startswith("Navkar"))
    assert planted["outcome"] in ("new", "review"), planted  # a genuinely new partner is never auto-merged
    assert client.post("/api/connect/erp/preview", headers=h, json={"system": "tally", "csv": csv, "commit": True}).status_code == 403
    ok = client.post("/api/connect/erp/preview", headers=login("neha"), json={"system": "tally", "csv": csv, "commit": True}).json()
    assert ok["committed"] == ok["rows"]


def test_erp_rejects_csv_without_name_column(client, login):
    r = client.post("/api/connect/erp/preview", headers=login("rakesh"), json={"system": "excel", "csv": "foo,bar\n1,2\n"})
    assert r.status_code == 422


def test_whatsapp_meta_payload_is_read(client, login):
    body = {"entry": [{"changes": [{"value": {"contacts": [{"wa_id": "919800000000", "profile": {"name": "X"}}],
                                              "messages": [{"from": "919800000000", "type": "text",
                                                            "text": {"body": "Need 40 classrooms with panels next month, Redington quoted"}}]}}]}]}
    r = client.post("/api/connect/whatsapp/webhook", headers=login("priya"), json=body).json()
    m = r["messages"][0]
    assert m["parsed"]["competitor"] == "redington"
    assert m["parsed"]["quantities"][0]["qty"] == 40
    assert m["signal"] is None  # read-only unless create=true


def test_crm_notes_batch(client, login):
    notes = [{"text": "Smog season, need air purifiers this quarter"}, {"text": "Boardroom refresh, Savex also quoted"}]
    r = client.post("/api/connect/crm/notes", headers=login("priya"), json={"notes": notes}).json()
    assert len(r["items"]) == 2
    assert ("Savex", 1) in [tuple(x) for x in r["competitors"]]
