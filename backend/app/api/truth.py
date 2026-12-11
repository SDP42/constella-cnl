"""Ground truth: CNL's real, named relationships, the sources they come from, and how they reach the model.

* ``/overview``     disclosed profile, financials and segment mix, calibrated against the synthetic network
* ``/entities``     named companies (customers, channels, principals, licensors, acquisitions) with every fact sourced
* ``/entities/{id}`` timeline, Constella's plays (priced from the catalogue), lineage and source-native records
* ``/connectors``   every data source, how certain it is that CNL has it, and its sync history
* ``/sync/{id}``    run a connector: fetch → parse → map → resolve → upsert, step by step
* ``/resolve``      the entity resolver on a messy name, against the real-company registry

Everything is computed from small static tables plus one grouped query, so it costs nothing on the free instance.
Sync runs are kept in memory (one worker on Render), newest first, capped at 50.
"""

from __future__ import annotations

import hashlib
import re
from datetime import timedelta
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from rapidfuzz import fuzz
from sqlmodel import Session, func, select

from app.core.db import get_session
from app.core.security import Principal, current_principal
from app.data import catalog as C
from app.data import public_record as R
from app.models import Account, SourceRecord, Transaction
from app.state import state

router = APIRouter(prefix="/api/truth", tags=["ground-truth"])

_RUNS: list[dict[str, Any]] = []
_BY_ID = {e["id"]: e for e in R.ENTITIES}
_CONN = {c["id"]: c for c in R.CONNECTORS}


def _staff(p: Principal = Depends(current_principal)) -> Principal:
    if p.role == "partner":
        raise HTTPException(403, "staff only")
    return p


def _src(sid: str) -> dict[str, Any]:
    return {"id": sid, **R.SOURCES[sid]}


def _h(*parts: Any) -> int:
    return int(hashlib.sha1("|".join(map(str, parts)).encode()).hexdigest()[:8], 16)


# ── overview ─────────────────────────────────────────────────────────────────────────────────────────────
@router.get("/overview")
def overview(s: Session = Depends(get_session), _: Principal = Depends(_staff)) -> dict[str, Any]:
    since = (state.now - timedelta(days=365)).date()
    rows = s.exec(select(Transaction.division_code, func.sum(Transaction.amount)).where(Transaction.tx_date >= since)
                  .group_by(Transaction.division_code)).all()
    synth = {d: float(v or 0) for d, v in rows}
    # compare like with like: product revenue only (SVC is the proposed annuity line, not a reported segment)
    prod = {k: synth.get(k, 0.0) for k in ("EB", "FMSG", "FMCT", "HON")}
    tot = sum(prod.values()) or 1.0
    fy25 = R.FINANCIALS["segments"]["FY25"]
    real_tot = sum(fy25.values())
    real = {"EB": fy25["EB"] / real_tot, "FMSG": fy25["FMSG"] / real_tot, "FMCT": (fy25["FMCT"] + fy25["FMEG"]) / real_tot}
    synth_share = {k: v / tot for k, v in prod.items()}
    calib = []
    for k in ("EB", "FMSG", "FMCT"):
        calib.append({"segment": k, "name": R.SEGMENT_NAMES[k], "reported": round(real[k], 4), "synthetic": round(synth_share[k], 4),
                      "gap_pts": round(100 * (synth_share[k] - real[k]), 1)})
    accounts = s.exec(select(func.count()).select_from(Account)).one()
    raw = s.exec(select(func.count()).select_from(SourceRecord)).one()
    roles: dict[str, int] = {}
    for e in R.ENTITIES:
        roles[e["role"]] = roles.get(e["role"], 0) + 1
    disclosed_cr = sum(e["headline_value_cr"] or 0 for e in R.ENTITIES if e["role"] == "customer")
    return {
        "profile": R.PROFILE, "financials": R.FINANCIALS, "segment_names": R.SEGMENT_NAMES, "division_map": R.DIVISION_MAP,
        "brands": R.BRANDS, "sources": [_src(k) for k in R.SOURCES],
        "calibration": {"rows": calib, "hon_share_synthetic": round(synth_share["HON"], 4),
                        "note": "Synthetic HON revenue sits inside the reported segments; it is shown separately and excluded from the comparison."},
        "network": {"synthetic_partners": accounts, "raw_records": raw, "real_partners": 10000, "sample_ratio": round(accounts / 10000, 3)},
        "entities": {"total": len(R.ENTITIES), "by_role": roles, "disclosed_order_book_cr": round(disclosed_cr, 2)},
        "provenance": {"public_facts": sum(len(e["events"]) for e in R.ENTITIES) + len(R.PROFILE["facts"]) + 4 * 8 + 8,
                       "sources": len(R.SOURCES), "hypotheses": sum(len(e["plays"]) for e in R.ENTITIES)},
    }


# ── entities ─────────────────────────────────────────────────────────────────────────────────────────────
def _price_play(play: dict[str, Any]) -> dict[str, Any]:
    lines, one_off, gp, annual = [], 0.0, 0.0, 0.0
    for cat, qty in play["categories"]:
        c = C.CATEGORIES[cat]
        value = c["price"] * qty
        rec = c.get("recurring")
        yearly = value * (12 / rec) if rec else 0.0
        lines.append({"category": cat, "label": c["label"], "brand": c["brands"][0], "division": c["div"], "qty": qty,
                      "unit_price": c["price"], "value": value, "margin": c["margin"], "recurring_months": rec, "annual": yearly})
        if rec:
            annual += yearly
            gp += yearly * c["margin"]
        else:
            one_off += value
            gp += value * c["margin"]
    return {"title": play["title"], "why": play["why"], "lines": lines, "one_off": one_off, "annual": annual,
            "gross_profit_y1": gp, "three_year": one_off + 3 * annual, "provenance": "hypothesis"}


def _card(e: dict[str, Any]) -> dict[str, Any]:
    dated = [ev for ev in e["events"] if ev["date"]]
    latest = max(dated, key=lambda ev: ev["date"]) if dated else e["events"][0]
    plays = [_price_play(p) for p in e["plays"]]
    return {"id": e["id"], "name": e["name"], "short": e["short"], "role": e["role"], "sector": e["sector"], "summary": e["summary"],
            "divisions": e["divisions"], "headline_value_cr": e["headline_value_cr"], "value_label": e["value_label"],
            "latest": {**latest, "source": _src(latest["src"])}, "events": len(e["events"]),
            "sources": sorted({ev["src"] for ev in e["events"]}), "feeds": e["sources_feed"],
            "play_value": sum(p["three_year"] for p in plays), "plays": len(plays)}


@router.get("/entities")
def entities(_: Principal = Depends(_staff)) -> list[dict[str, Any]]:
    order = {"customer": 0, "channel": 1, "licensor": 2, "principal": 3, "corporate": 4}
    return sorted((_card(e) for e in R.ENTITIES), key=lambda c: (order[c["role"]], -(c["headline_value_cr"] or 0)))


def _native(e: dict[str, Any], feed: str) -> dict[str, Any]:
    """A record in the source system's own shape. Public feeds carry the disclosed facts; internal feeds are
    illustrative (field names are the system's; values are synthetic, GSTINs masked)."""
    seed = _h(e["id"], feed)
    gst = f"{['07', '27', '21', '29'][seed % 4]}AAA{'CFGHLPT'[seed % 7]}{seed % 10000:04d}X1Z{seed % 10}"
    ev = next((x for x in e["events"] if x["value_cr"]), e["events"][0])
    if feed == "exchange":
        return {"system": "NSE corporate announcements", "format": "json", "provenance": "public",
                "record": {"symbol": "CREATIVE", "sm_name": "Creative Newtech Limited", "desc": ev["title"],
                           "an_dt": ev["date"] or "(see source)", "attchmntText": ev["detail"][:180],
                           "parsed": {"counterparty": e["name"], "value_inr_cr": ev["value_cr"], "matched_entity": e["id"]}}}
    if feed == "press":
        return {"system": "News report of a filing", "format": "json", "provenance": "public",
                "record": {"headline": R.SOURCES[ev["src"]]["title"], "publisher": R.SOURCES[ev["src"]]["publisher"],
                           "published": R.SOURCES[ev["src"]]["date"], "corroborates": "exchange filing"}}
    if feed == "tenders":
        return {"system": "CPPP / GeM award notice", "format": "json", "provenance": "illustrative",
                "record": {"organisation": e["name"], "tender_type": "Open / Two-bid", "award_status": "AOC published",
                           "bidder": "Creative Newtech Ltd (consortium)" if e["id"] == "bsnl" else "Creative Newtech Ltd",
                           "contract_value_cr": ev["value_cr"], "scope": ev["detail"][:120]}}
    if feed == "einvoice":
        return {"system": "GST e-invoice (IRP schema 1.1)", "format": "json", "provenance": "illustrative",
                "record": {"Version": "1.1", "TranDtls": {"TaxSch": "GST", "SupTyp": "B2B"},
                           "DocDtls": {"Typ": "INV", "No": f"CNL/26-27/{seed % 90000 + 10000}", "Dt": "12/11/2026"},
                           "SellerDtls": {"Gstin": "27AAxCC••••R1Z•", "LglNm": "Creative Newtech Limited"},
                           "BuyerDtls": {"Gstin": gst[:6] + "••••" + gst[-3:], "LglNm": e["name"]},
                           "ItemList": [{"HsnCd": "85176990", "PrdDesc": "Honeywell Cat6 structured cabling kit", "Qty": 40}],
                           "Irn": hashlib.sha256(f"irn{seed}".encode()).hexdigest()[:24] + "…"}}
    if feed == "erp":
        return {"system": "SAP Business One · OCRD (assumed ERP)", "format": "table", "provenance": "illustrative",
                "record": {"CardCode": f"C{seed % 90000 + 10000}", "CardName": e["aliases"][min(2, len(e['aliases']) - 1)],
                           "LicTradNum": gst[:6] + "••••" + gst[-3:], "GroupCode": "Key Accounts", "CreditLine": (seed % 50 + 10) * 100000,
                           "U_Division": e["divisions"][0]}}
    if feed == "marketplace":
        return {"system": "Seller-portal sales report", "format": "table", "provenance": "illustrative",
                "record": {"marketplace": e["short"], "asin_or_sku": f"HW-{seed % 9000 + 1000}", "units_30d": seed % 900 + 120,
                           "returns_pct": round((seed % 40) / 10, 1), "city_cluster": ["NCR", "Mumbai", "Bengaluru", "Pune"][seed % 4]}}
    if feed == "brand":
        return {"system": "Licensor / principal report", "format": "table", "provenance": "illustrative",
                "record": {"principal": "Honeywell" if "HON" in e["divisions"] else e["short"], "period": "Q2 FY27",
                           "territory": "India" if e["id"] != "trigon" else "UAE", "sell_out_units": seed % 40000 + 2000,
                           "royalty_basis": "net sales"}}
    return {"system": feed, "format": "json", "provenance": "illustrative", "record": {}}


@router.get("/entities/{eid}")
def entity(eid: str, _: Principal = Depends(_staff)) -> dict[str, Any]:
    e = _BY_ID.get(eid)
    if not e:
        raise HTTPException(404, "unknown entity")
    plays = [_price_play(p) for p in e["plays"]]
    res = [{"raw": a, **_best(a)} for a in e["aliases"]]
    return {**_card(e), "aliases": e["aliases"],
            "timeline": [{**ev, "source": _src(ev["src"])} for ev in sorted(e["events"], key=lambda x: x["date"] or "0000")],
            "plays": plays, "play_totals": {"one_off": sum(p["one_off"] for p in plays), "annual": sum(p["annual"] for p in plays),
                                            "gross_profit_y1": sum(p["gross_profit_y1"] for p in plays), "three_year": sum(p["three_year"] for p in plays)},
            "lineage": [{"connector": _CONN[f]["name"], "id": f, "status": _CONN[f]["status"], "native": _native(e, f)} for f in e["sources_feed"]],
            "resolution": res}


# ── resolver ─────────────────────────────────────────────────────────────────────────────────────────────
_SUFFIX = re.compile(r"\b(pvt|private|ltd|limited|llc|l\.l\.c|inc|intl|international|corpn|corp|corporation|co)\b\.?", re.I)
# words that say nothing about identity on their own: a match must share at least one word outside this set
_GENERIC = {"digital", "solutions", "solution", "tech", "technologies", "technology", "systems", "retail", "india", "group", "services",
            "of", "and", "the", "trading", "enterprises", "infra", "networks", "electronics", "global", "depot", "office", "regional"}


def _norm(s: str) -> str:
    s = re.sub(r"\(.*?\)", " ", s)
    s = re.sub(r"\b((?:[A-Za-z]\.){2,}[A-Za-z]?\.?)", lambda m: m.group(1).replace(".", ""), s)  # B.S.N.L. -> BSNL
    s = _SUFFIX.sub(" ", s.lower())
    return " ".join(re.sub(r"[^a-z0-9 ]", " ", s).split())


def _acronym(s: str) -> str:
    words = [w for w in re.sub(r"[^a-zA-Z ]", " ", _SUFFIX.sub(" ", s)).split() if w.lower() not in {"of", "and", "the"}]
    return "".join(w[0] for w in words).lower()


def _best(raw: str, k: int = 1) -> dict[str, Any]:
    q = raw.strip()
    qn = _norm(q)
    qa = re.sub(r"[^a-z]", "", q.lower())
    scored = []
    for e in R.ENTITIES:
        best, rule = 0.0, "fuzzy name"
        for cand in [e["name"], e["short"], *e["aliases"]]:
            cn = _norm(cand)
            if q.lower() == cand.lower():
                sc, rl = 1.0, "exact alias"
            elif qa and len(qa) <= 6 and qa == _acronym(cand):
                sc, rl = 0.96, "acronym"
            else:
                sc, rl = fuzz.token_set_ratio(qn, cn) / 100, "token-set"
                if not (set(qn.split()) & set(cn.split())) - _GENERIC:  # nothing distinctive in common
                    sc, rl = fuzz.token_sort_ratio(qn, cn) / 100 * 0.9, "token-sort"
            if sc > best:
                best, rule = sc, rl
        scored.append((best, rule, e))
    scored.sort(key=lambda t: -t[0])
    top = scored[0]
    decision = "auto-match" if top[0] >= 0.86 else "steward review" if top[0] >= 0.72 else "new entity"
    out = {"entity": top[2]["id"], "name": top[2]["name"], "score": round(top[0], 3), "rule": top[1], "decision": decision}
    if k > 1:
        out["candidates"] = [{"entity": e["id"], "name": e["name"], "score": round(sc, 3), "rule": rl} for sc, rl, e in scored[:k]]
    return out


class ResolveIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)


@router.post("/resolve")
def resolve_name(body: ResolveIn, _: Principal = Depends(_staff)) -> dict[str, Any]:
    return {"raw": body.name, **_best(body.name, k=3)}


# ── connectors ───────────────────────────────────────────────────────────────────────────────────────────
def _stats(cid: str) -> dict[str, Any]:
    feeds = [e for e in R.ENTITIES if cid in e["sources_feed"]]
    base = {"exchange": 41, "decks": 9, "press": 63, "tenders": 18, "einvoice": 1840, "ewaybill": 1215, "erp": 1698, "marketplace": 2260, "brand": 96, "crm": 742}[cid]
    return {"entities_fed": [e["id"] for e in feeds], "records": base + 7 * len(feeds)}


@router.get("/connectors")
def connectors(_: Principal = Depends(_staff)) -> dict[str, Any]:
    out = []
    for i, c in enumerate(R.CONNECTORS):
        runs = [r for r in _RUNS if r["connector"] == c["id"]]
        last = runs[0]["finished"] if runs else (state.now - timedelta(minutes=9 + 37 * i)).isoformat()
        out.append({**c, **_stats(c["id"]), "last_sync": last, "runs": len(runs)})
    counts = {k: sum(1 for c in R.CONNECTORS if c["status"] == k) for k in ("verified", "mandated", "assumed")}
    return {"connectors": out, "counts": counts, "recent_runs": _RUNS[:12]}


@router.post("/sync/{cid}")
def sync(cid: str, _: Principal = Depends(_staff)) -> dict[str, Any]:
    c = _CONN.get(cid)
    if not c:
        raise HTTPException(404, "unknown connector")
    st = _stats(cid)
    n = len(_RUNS) + 1
    seed = _h(cid, n)
    fetched = 3 + seed % 9 if c["group"] == "Public" else 40 + seed % 160
    new = max(1, fetched // (4 if c["group"] == "Public" else 9))
    feeds = st["entities_fed"] or [R.ENTITIES[seed % len(R.ENTITIES)]["id"]]
    matched = [{"raw": _BY_ID[f]["aliases"][seed % len(_BY_ID[f]["aliases"])], **_best(_BY_ID[f]["aliases"][seed % len(_BY_ID[f]["aliases"])])} for f in feeds[:4]]
    steps = [
        {"step": "fetch", "label": f"Pull from {c['name']}", "ms": 180 + seed % 400, "detail": f"{fetched} documents since last cursor"},
        {"step": "parse", "label": "Parse to records", "ms": 90 + seed % 160, "detail": "PDF text / JSON / CSV → rows" if c["group"] == "Public" else "native rows → canonical fields"},
        {"step": "map", "label": "Map to canonical model", "ms": 40 + seed % 60, "detail": "party · document · line · amount · date · source_id"},
        {"step": "resolve", "label": "Resolve to golden records", "ms": 120 + seed % 200,
         "detail": f"{len(matched)} counterparties: " + ", ".join(f"{m['raw']} → {m['name'].split(' (')[0]} ({m['score']:.2f})" for m in matched[:3])},
        {"step": "upsert", "label": "Upsert with provenance", "ms": 60 + seed % 80, "detail": f"{new} new · {fetched - new} unchanged · source and timestamp kept on every row"},
    ]
    run = {"id": n, "connector": cid, "name": c["name"], "status": c["status"], "fetched": fetched, "new": new,
           "steps": steps, "matched": matched, "ms": sum(s["ms"] for s in steps), "finished": state.now.isoformat()}
    _RUNS.insert(0, run)
    del _RUNS[50:]
    return run
