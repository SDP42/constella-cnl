"""The 'without Constella' lens: same data, old shape, scoped like everything else."""


def test_each_seat_gets_its_before_view(client, login):
    best = client.get("/api/legacy/showcase", headers=login("priya")).json()
    assert best["records"] >= 2
    for persona, path in [("priya", "inbox"), ("priya", "accounts"), ("rakesh", "command"), ("neha", "data"),
                          ("meera", "solutions"), ("vikram", "partner"), ("priya", f"accounts/{best['id']}")]:
        r = client.get(f"/api/legacy/{path}", headers=login(persona))
        assert r.status_code == 200, (persona, path, r.text)
        assert "after" in r.json()


def test_before_views_respect_roles(client, login):
    assert client.get("/api/legacy/command", headers=login("priya")).status_code == 403
    assert client.get("/api/legacy/data", headers=login("meera")).status_code == 403
    assert client.get("/api/legacy/inbox", headers=login("vikram")).status_code == 403


def test_customer_master_shows_duplicates_constella_merges(client, login):
    d = client.get("/api/legacy/data", headers=login("neha")).json()
    assert d["after"]["records"] > d["after"]["partners"]  # several ERP rows per real partner
    names = {r["name"] for r in d["rows"]}
    assert len(names) > 1


def test_mis_covers_closed_months_only(client, login):
    d = client.get("/api/legacy/command", headers=login("rakesh")).json()
    assert len(d["months"]) == 6
    assert all(sum(m[k] for k in d["divisions"]) > 0 for m in d["months"])


def test_partner_sees_only_own_dealings(client, login):
    d = client.get("/api/legacy/partner", headers=login("vikram")).json()
    assert d["name"] == "TechNova Systems"
    assert len(d["contacts"]) == 5


def test_desk_simulator_has_a_real_partner_and_its_trap(client, login):
    d = client.get("/api/legacy/desk", headers=login("priya")).json()
    assert d["mail"]["needs"] and d["products"]
    assert len(d["constella"]["names"]) == len(d["ledgers"])
    assert all(l["price"] > 0 for l in d["constella"]["solution"]["lines"])
    assert client.get("/api/legacy/desk", headers=login("vikram")).status_code == 403
