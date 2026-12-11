"""The 'without Constella' lens: the same records, shown the way CNL's tools show them today.

Every view here is read from the same database the rest of the prototype uses. Nothing is invented:
the legacy views simply leave out what Constella adds (the merge across divisions, scores, ranking,
routing, suggestions). Each view also returns `after`, the handful of numbers Constella shows for the
same slice, so the switch between lenses compares like with like.
"""

from __future__ import annotations

from collections import defaultdict
from datetime import timedelta
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, col, select

from app.core.db import get_session
from app.core.security import Principal, can_see_account, current_principal, mask
from app.data import catalog as C
from app.models import Account, Opportunity, Product, SalesRep, SolutionTemplate, SourceRecord, Transaction
from app.state import state

router = APIRouter(prefix="/api/legacy", tags=["legacy"])

SYSTEM = {"sap_b1": "SAP Business One", "tally": "Tally Prime", "zoho": "Zoho Books", "excel": "Excel sheet"}
DIV = {"EB": "Enterprise Business", "FMSG": "Gadgets", "FMCT": "Consumer Tech", "HON": "Honeywell", "SVC": "Services"}
OPEN = ("new", "assigned", "accepted", "contacted", "proposal", "negotiation")


def _label(cat: str) -> str:
    return C.CATEGORIES.get(cat, {}).get("label", cat.replace("_", " ").title())


def _open_opps(s: Session, p: Principal, accs: dict[int, Account]) -> list[Opportunity]:
    out = []
    for o in s.exec(select(Opportunity).where(Opportunity.in_holdout == False)).all():  # noqa: E712
        a = accs.get(o.account_id)
        if o.status.value in OPEN and a is not None and can_see_account(p, a):
            out.append(o)
    return out


def _gstin(p: Principal, g: str | None) -> str | None:
    return g if p.can("pii:view") else mask(g)


@router.get("/inbox")
def inbox(s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    """Before: the ERP's customer follow-up list. Alphabetical, backward-looking, nothing ranked."""
    if p.role == "partner":
        raise HTTPException(403, "not for partners")
    accs = {a.id: a for a in s.exec(select(Account)).all()}
    mine = [a for a in accs.values() if can_see_account(p, a)]
    rows = []
    for a in sorted(mine, key=lambda a: a.name.lower())[:40]:
        t = s.exec(select(Transaction).where(Transaction.account_id == a.id).order_by(col(Transaction.tx_date).desc())).first()
        rows.append({"customer": a.name, "city": a.city, "last_invoice": t.tx_date.isoformat() if t else None,
                     "last_item": _label(t.category) if t else None, "last_amount": round(t.amount) if t else None,
                     "outstanding": round(a.credit_used), "credit_days": a.avg_payment_days})
    opps = sorted(_open_opps(s, p, accs), key=lambda o: -o.score)
    return {
        "title": "Customer follow-up list", "system": "SAP Business One · Sales > Customer list (export)",
        "rows": rows, "total": len(mine),
        "after": {"actions": len(opps), "top10_value": round(sum(o.est_value for o in opps[:10])),
                  "escalated": sum(1 for o in opps if o.escalation_level > 0), "kinds": len({o.kind.value for o in opps})},
    }


@router.get("/accounts")
def accounts(s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    """Before: the customer master, one row per ERP record. The same partner appears once per division."""
    if p.role == "partner":
        raise HTTPException(403, "not for partners")
    accs = {a.id: a for a in s.exec(select(Account)).all()}
    recs = [r for r in s.exec(select(SourceRecord)).all()
            if r.account_id in accs and can_see_account(p, accs[r.account_id])]
    recs.sort(key=lambda r: (r.raw_name.lower().replace(" ", ""), r.division_code))
    rows = [{"name": r.raw_name, "division": DIV.get(r.division_code, r.division_code), "system": SYSTEM.get(r.system, r.system),
             "gstin": _gstin(p, r.raw_gstin), "city": r.city, "phone": "on file" if r.phone else None} for r in recs[:60]]
    golden = len({r.account_id for r in recs})
    return {"title": "Customer master", "system": "4 ERPs · SAP B1, Tally, Zoho, Excel (combined export)",
            "rows": rows, "total": len(recs),
            "after": {"records": len(recs), "partners": golden, "duplicates": len(recs) - golden,
                      "no_gstin": sum(1 for r in recs if not r.raw_gstin)}}


@router.get("/showcase")
def showcase(s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    """The partner with the most ERP records among those this seat can see: the clearest before/after."""
    if p.role == "partner":
        raise HTTPException(403, "not for partners")
    accs = {a.id: a for a in s.exec(select(Account)).all() if can_see_account(p, a)}
    n: dict[int, int] = defaultdict(int)
    for aid in s.exec(select(SourceRecord.account_id)).all():
        if aid in accs:
            n[aid] += 1
    best = max(n, key=lambda i: (n[i], -i)) if n else next(iter(accs), None)
    return {"id": best, "name": accs[best].name if best else None, "records": n.get(best, 0)}


@router.get("/accounts/{aid}")
def account(aid: int, s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    """Before: one ledger per division, each under its own name, in its own system."""
    a = s.get(Account, aid)
    if not a or not can_see_account(p, a):
        raise HTTPException(404, "account not found")
    recs = s.exec(select(SourceRecord).where(SourceRecord.account_id == aid)).all()
    tx = s.exec(select(Transaction).where(Transaction.account_id == aid).order_by(col(Transaction.tx_date).desc())).all()
    by_div: dict[str, list[Transaction]] = defaultdict(list)
    for t in tx:
        by_div[t.division_code].append(t)
    ledgers = []
    seen = set()
    for r in sorted(recs, key=lambda r: r.division_code):
        dup = r.division_code in seen  # a second master record for the same division: invoices sit on the first
        seen.add(r.division_code)
        ts = [] if dup else by_div.get(r.division_code, [])
        ledgers.append({"duplicate": dup, "division": DIV.get(r.division_code, r.division_code), "system": SYSTEM.get(r.system, r.system),
                        "name": r.raw_name, "gstin": _gstin(p, r.raw_gstin), "city": r.city,
                        "invoices": [{"date": t.tx_date.isoformat(), "item": _label(t.category), "qty": t.qty, "amount": round(t.amount)} for t in ts[:5]],
                        "count": len(ts), "total": round(sum(t.amount for t in ts))})
    for d, ts in by_div.items():  # divisions that sold to them with no master record of their own
        if d not in seen:
            ledgers.append({"division": DIV.get(d, d), "system": "No master record", "name": a.name, "gstin": None, "city": a.city,
                            "invoices": [{"date": t.tx_date.isoformat(), "item": _label(t.category), "qty": t.qty, "amount": round(t.amount)} for t in ts[:5]],
                            "count": len(ts), "total": round(sum(t.amount for t in ts))})
    since = state.now.date() - timedelta(days=365)
    spend = sum(t.amount for t in tx if t.tx_date > since)
    bought = {t.category for t in tx}
    opps = [o for o in s.exec(select(Opportunity).where(Opportunity.account_id == aid)).all() if o.status.value in OPEN]
    return {"title": "Customer ledgers", "system": f"{len(ledgers)} separate ledgers", "name": a.name, "ledgers": ledgers,
            "after": {"spend_12m": round(spend), "wallet": round(a.est_annual_tech_spend),
                      "share": round(spend / max(1.0, a.est_annual_tech_spend), 4),
                      "whitespace": len([c for c in C.CATEGORIES if c not in bought]), "open_opps": len(opps),
                      "open_value": round(sum(o.est_value for o in opps))}}


@router.get("/command")
def command(s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    """Before: the monthly sales MIS. Revenue by division and region, after the month has closed."""
    if not p.can("read:all"):
        raise HTTPException(403, "head office only")
    end = state.now.date().replace(day=1)  # an MIS covers closed months only
    start = end
    for _ in range(6):
        start = (start - timedelta(days=1)).replace(day=1)
    months: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))
    region: dict[str, float] = defaultdict(float)
    cust: dict[int, float] = defaultdict(float)
    accs = {a.id: a for a in s.exec(select(Account)).all()}
    for t in s.exec(select(Transaction).where(Transaction.tx_date >= start, Transaction.tx_date < end)).all():
        m = t.tx_date.strftime("%b %Y")
        months[m][t.division_code] += t.amount
        region[accs[t.account_id].region] += t.amount
        cust[t.account_id] += t.amount
    order = sorted(months, key=lambda m: (m[-4:], ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].index(m[:3])))
    opps = _open_opps(s, p, accs)
    stalled = [o for o in opps if o.escalation_level > 0]
    return {"title": "Monthly sales MIS", "system": "Excel · MIS_Sales_FY27.xlsx (compiled from 4 ERPs)",
            "divisions": list(DIV.values()), "months": [{"month": m, **{DIV[d]: round(months[m].get(d, 0)) for d in DIV}} for m in order],
            "regions": [{"region": r, "revenue": round(v)} for r, v in sorted(region.items(), key=lambda x: -x[1])],
            "top": [{"customer": accs[i].name, "revenue": round(v)} for i, v in sorted(cust.items(), key=lambda x: -x[1])[:10]],
            "after": {"open": len(opps), "open_value": round(sum(o.est_value for o in opps)), "stalled": len(stalled),
                      "stalled_value": round(sum(o.est_value for o in stalled))}}


@router.get("/data")
def data(s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    """Before: four systems' raw customer records, never joined. Shown as the groups that are really one partner."""
    if not p.can("data:read"):
        raise HTTPException(403, "data team only")
    recs = s.exec(select(SourceRecord)).all()
    groups: dict[int, list[SourceRecord]] = defaultdict(list)
    for r in recs:
        if r.account_id:
            groups[r.account_id].append(r)
    big = sorted(groups.values(), key=lambda g: (-len(g), g[0].account_id or 0))[:8]
    by_sys: dict[str, int] = defaultdict(int)
    for r in recs:
        by_sys[SYSTEM.get(r.system, r.system)] += 1
    rows = [{"system": SYSTEM.get(r.system, r.system), "division": DIV.get(r.division_code, r.division_code), "name": r.raw_name,
             "gstin": _gstin(p, r.raw_gstin), "phone": "on file" if r.phone else None, "pincode": r.pincode, "city": r.city}
            for g in big for r in sorted(g, key=lambda r: r.system)]
    return {"title": "Raw customer records", "system": "4 systems, exported side by side", "rows": rows, "by_system": by_sys,
            "total": len(recs), "after": {"records": len(recs), "partners": len(groups),
                                          "auto": sum(1 for r in recs if r.match_confidence >= 0.9),
                                          "no_gstin": sum(1 for r in recs if not r.raw_gstin)}}


@router.get("/solutions")
def solutions(s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    """Before: one price list per division. A campus project means stitching four of them in a spreadsheet."""
    if p.role == "partner":
        raise HTTPException(403, "not for partners")
    prods = s.exec(select(Product)).all()
    lists = []
    for d, name in DIV.items():
        ps = sorted([x for x in prods if x.division_code == d], key=lambda x: -x.unit_price)[:6]
        if ps:
            lists.append({"division": name, "items": [{"sku": x.sku, "name": x.name, "brand": x.brand, "price": round(x.unit_price)} for x in ps],
                          "count": sum(1 for x in prods if x.division_code == d)})
    tpls = s.exec(select(SolutionTemplate)).all()
    return {"title": "Division price lists", "system": "5 PDFs / Excel price lists, one per division", "lists": lists,
            "after": {"templates": len(tpls), "skus": len(prods), "divisions": len(lists)}}


@router.get("/partner")
def partner(s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    """Before, seen by the partner: one CNL contact per division, separate quotes and invoices."""
    aid = p.account_id if p.role == "partner" else 1
    a = s.get(Account, aid)
    if not a or not can_see_account(p, a):
        raise HTTPException(404, "account not found")
    reps = s.exec(select(SalesRep).where(SalesRep.role == "rep")).all()
    contacts = []
    for d, name in DIV.items():
        r = next((r for r in reps if r.division_code == d and r.region == a.region), None) or next((r for r in reps if r.division_code == d), None)
        contacts.append({"division": name, "contact": r.name if r else "Branch desk", "via": "Phone / WhatsApp", "quote": "PDF by email"})
    tx = s.exec(select(Transaction).where(Transaction.account_id == aid).order_by(col(Transaction.tx_date).desc())).all()
    opps = [o for o in s.exec(select(Opportunity).where(Opportunity.account_id == aid)).all() if o.status.value in OPEN]
    return {"title": "Dealing with CNL", "system": "Email, WhatsApp and PDF quotes", "name": a.name, "contacts": contacts,
            "invoices": [{"date": t.tx_date.isoformat(), "division": DIV.get(t.division_code, t.division_code), "item": _label(t.category), "amount": round(t.amount)} for t in tx[:10]],
            "after": {"proposals": len(opps), "value": round(sum(o.est_value for o in opps)), "contacts": 1}}


@router.get("/desk")
def desk(s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    """Everything the 'CNL desk today' simulator needs for one real partner: the lead it would send, its records as
    each ERP holds them, the division price lists, and what Constella knows about the same partner."""
    from app.api.accounts import account_twin  # the twin, as the Account twin screen shows it

    if p.role == "partner":
        raise HTTPException(403, "not for partners")
    aid = showcase(s, p)["id"]
    if aid is None:
        raise HTTPException(404, "no partner visible to this seat")
    a = s.get(Account, aid)
    twin = account_twin(aid, s, p)
    led = account(aid, s, p)
    prods = s.exec(select(Product)).all()
    # the best-fitting solution that is not already complete: the lead asks for it
    sols = [x for x in twin["solutions"] if x.get("fit") and x.get("coverage", 1) < 1] or twin["solutions"]
    sol = sols[0]
    lines = []
    for c in sol["components"]:
        cands = sorted([x for x in prods if x.category == c["category"]], key=lambda x: x.unit_price)
        if not cands:
            continue
        pick = cands[len(cands) // 2]
        lines.append({"category": c["category"], "label": c["label"], "division": DIV.get(c["division"], c["division"]), "owned": c["owned"],
                      "qty": max(1, int(c.get("per100", 1))), "sku": pick.sku, "name": pick.name, "price": round(pick.unit_price), "margin": pick.margin_pct})
    need = [x for x in lines if not x["owned"]] or lines
    first = led["ledgers"][0]["name"] if led["ledgers"] else a.name
    return {
        "account": {"id": a.id, "name": a.name, "city": a.city, "vertical": a.vertical, "type": a.account_type.value},
        "mail": {"from": f"purchase@{a.name.split()[0].lower()}{a.name.split()[-1][:4].lower()}.in", "name": first,
                 "subject": f"Enquiry: {sol['name']} for a {a.vertical} client, {a.city}",
                 "needs": [{"category": x["category"], "label": x["label"], "qty": x["qty"]} for x in need]},
        "ledgers": led["ledgers"],
        "products": [{"sku": x.sku, "name": x.name, "brand": x.brand, "category": x.category, "label": _label(x.category),
                      "division": DIV.get(x.division_code, x.division_code), "price": round(x.unit_price)} for x in prods],
        "constella": {
            "names": [l["name"] for l in led["ledgers"]], "systems": sorted({l["system"] for l in led["ledgers"]}),
            "divisions": [{"name": d["name"], "spend": round(d["spend"])} for d in twin["divisions"]],
            "spend_12m": twin["account"]["spend_12m"], "wallet": twin["account"]["est_annual_tech_spend"], "share": twin["account"]["wallet_share"],
            "credit_limit": a.credit_limit, "credit_used": a.credit_used, "headroom": max(0.0, a.credit_limit - a.credit_used), "pay_days": a.avg_payment_days,
            "solution": {"name": sol["name"], "lines": lines},
            "opportunities": [{"title": o["title"], "value": o["est_value"], "kind": o["kind"], "lead": (o.get("lead_rep") or {}).get("name")} for o in twin["opportunities"]],
            "owner": (twin.get("owner") or {}).get("name"),
        },
    }
