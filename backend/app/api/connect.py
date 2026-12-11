"""Connect: how CNL's existing systems feed Constella.

* ERP exports (Tally, SAP Business One, Zoho Books, Excel) are dropped in as CSV. Headers are mapped automatically,
  every row is resolved to a golden account with the same resolver the pipeline uses, and nothing is written unless a
  data steward commits it.
* WhatsApp Business: accepts the Meta Cloud API webhook shape (or a plain {phone|account_id, text}), maps the sender's
  phone to an account and turns the message into an intent signal through whisper capture.
* CRM notes: a batch of call/visit notes is read for intent, timing, quantities and competitor mentions.

Free-tier budget: inputs are capped (300 KB CSV, 2 000 rows, 100 notes) and processed as streams of small dicts.
"""

from __future__ import annotations

import csv
import io
import re
from collections import Counter
from datetime import timedelta
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlmodel import Session, func, select

from app.api.schemas import CaptureIn
from app.core.db import get_session
from app.core.security import Principal, current_principal, require
from app.data.unify import resolve
from app.models import Account, Interaction, Signal, SourceRecord
from app.services import capture as cap
from app.state import state

router = APIRouter(prefix="/api/connect", tags=["connect"])

SYSTEMS = {
    "tally": {"name": "Tally Prime", "kind": "ERP", "divisions": ["HON", "FMCT"], "method": "Daily XML/CSV export of Sundry Debtors and Sales Vouchers, or Tally ODBC on port 9000"},
    "sap_b1": {"name": "SAP Business One", "kind": "ERP", "divisions": ["EB"], "method": "Service Layer REST (BusinessPartners, Invoices) or a scheduled CSV of OCRD / OINV"},
    "zoho": {"name": "Zoho Books / CRM", "kind": "ERP + CRM", "divisions": ["FMSG"], "method": "Zoho REST API with OAuth, contacts and invoices modules"},
    "excel": {"name": "Excel / Google Sheets", "kind": "Spreadsheet", "divisions": ["SVC"], "method": "Upload or a shared sheet link, mapped once and remembered"},
}
CHANNELS = {
    "whatsapp": {"name": "WhatsApp Business", "method": "Meta Cloud API webhook: messages arrive as JSON, sender phone maps to the partner"},
    "call": {"name": "Calls (CRM log)", "method": "Call notes from the CRM or the dialler, read for intent"},
    "visit": {"name": "Field visits", "method": "Beat plan check-ins with a voice or text note"},
    "email": {"name": "Email", "method": "A forwarding address (deals@…) or a Gmail/Outlook add-on"},
}

# header aliases seen in real exports
ALIASES = {
    "raw_name": ["party name", "ledger name", "name", "account name", "customer name", "cardname", "card name", "company", "customer", "contact name", "display name", "partner"],
    "raw_gstin": ["gstin", "gst no", "gst number", "gstin/uin", "lictradnum", "gst", "tax id", "gst_no"],
    "phone": ["phone", "mobile", "mobile no", "phone1", "contact", "whatsapp", "cellular", "phone number"],
    "pincode": ["pincode", "pin code", "pin", "zipcode", "zip code", "zip", "postal code"],
    "city": ["city", "town", "district", "billing city", "location"],
    "amount": ["amount", "balance", "closing balance", "total", "doctotal", "invoice total", "outstanding", "value"],
}
MAX_CSV = 300_000
MAX_ROWS = 2000


def _digits(s: str | None) -> str:
    return re.sub(r"\D", "", s or "")[-10:]


def _map_headers(headers: list[str]) -> dict[str, str]:
    norm = {h: re.sub(r"[^a-z0-9/ ]", "", h.lower()).strip() for h in headers}
    out: dict[str, str] = {}
    for field, names in ALIASES.items():
        for h, n in norm.items():
            if n in names and h not in out.values():
                out[field] = h
                break
    return out


@router.get("/sources")
def sources(s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    """Every connected system with live counts from the database."""
    if p.role == "partner":
        raise HTTPException(403, "staff only")
    rows = s.exec(select(SourceRecord.system, SourceRecord.division_code, func.count(), func.sum(SourceRecord.match_confidence),
                         func.count(SourceRecord.raw_gstin)).group_by(SourceRecord.system, SourceRecord.division_code)).all()
    erp: dict[str, dict[str, Any]] = {}
    for sy, div, n, conf, with_gst in rows:
        e = erp.setdefault(sy, {"id": sy, **SYSTEMS.get(sy, {"name": sy, "kind": "ERP", "method": ""}), "records": 0, "with_gstin": 0, "conf": 0.0, "by_division": {}})
        e["records"] += n
        e["with_gstin"] += with_gst
        e["conf"] += float(conf or 0)
        e["by_division"][div] = n
    for i, e in enumerate(erp.values()):
        e["avg_confidence"] = round(e.pop("conf") / max(1, e["records"]), 3)
        e["gstin_coverage"] = round(e["with_gstin"] / max(1, e["records"]), 3)
        e["last_sync"] = (state.now - timedelta(minutes=17 + 41 * i)).isoformat()
        e["status"] = "healthy" if e["gstin_coverage"] > 0.6 else "needs attention"
    ch = dict(s.exec(select(Interaction.channel, func.count()).group_by(Interaction.channel)).all())
    since = state.now - timedelta(days=30)
    recent = dict(s.exec(select(Interaction.channel, func.count()).where(Interaction.ts >= since).group_by(Interaction.channel)).all())
    channels = [{"id": k, **v, "records": ch.get(k, 0), "last_30d": recent.get(k, 0)} for k, v in CHANNELS.items()]
    golden = s.exec(select(func.count()).select_from(Account)).one()
    total = sum(e["records"] for e in erp.values())
    signals = s.exec(select(func.count()).select_from(Signal)).one()
    return {"erp": sorted(erp.values(), key=lambda e: -e["records"]), "channels": channels,
            "golden": {"accounts": golden, "raw_records": total, "collapse": round(total / max(1, golden), 2), "signals": signals}}


@router.get("/sample/{system}")
def sample(system: Literal["tally", "sap_b1", "zoho", "excel"], s: Session = Depends(get_session),
           p: Principal = Depends(require("read:all"))) -> dict[str, Any]:
    """A realistic export in that system's own column names, built from its raw records (names as keyed, GSTINs missing)."""
    recs = s.exec(select(SourceRecord).where(SourceRecord.system == system).limit(40)).all()
    head = {"tally": ["Ledger Name", "GSTIN/UIN", "Mobile No", "Pincode", "City", "Closing Balance"],
            "sap_b1": ["CardName", "LicTradNum", "Phone1", "ZipCode", "City", "DocTotal"],
            "zoho": ["Display Name", "GST No", "Mobile", "Zip Code", "Billing City", "Outstanding"],
            "excel": ["Customer", "GST", "Phone", "PIN", "City", "Value"]}[system]
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(head)
    for i, r in enumerate(recs):
        w.writerow([r.raw_name, r.raw_gstin or "", r.phone or "", r.pincode or "", r.city or "", 25_000 + (i * 7919) % 900_000])
    w.writerow(["Navkar Digital Solutions (new)", "", "+91 9800012345", "411045", "Pune", 182000])  # a genuinely new partner
    return {"system": system, "csv": buf.getvalue(), "rows": len(recs) + 1}


class ErpIn(BaseModel):
    system: Literal["tally", "sap_b1", "zoho", "excel"]
    csv: str = Field(min_length=10, max_length=MAX_CSV)
    commit: bool = False


@router.post("/erp/preview")
def erp_preview(body: ErpIn, s: Session = Depends(get_session), p: Principal = Depends(require("read:all"))) -> dict[str, Any]:
    """Map the columns, resolve every row to a golden account, and (stewards only) commit the rows as source records."""
    reader = csv.DictReader(io.StringIO(body.csv))
    mapping = _map_headers(reader.fieldnames or [])
    if "raw_name" not in mapping:
        raise HTTPException(422, f"could not find a name column in {reader.fieldnames}")
    rows: list[dict[str, Any]] = []
    for i, r in enumerate(reader):
        if i >= MAX_ROWS:
            break
        rec = {f: (r.get(h) or "").strip() or None for f, h in mapping.items()}
        if not rec.get("raw_name"):
            continue
        if rec.get("raw_gstin"):
            rec["raw_gstin"] = rec["raw_gstin"].upper()
        rows.append(rec)
    accs = [{"id": a.id, "name": a.name, "city": a.city, "gstin": a.gstin, "pan": a.pan}
            for a in s.exec(select(Account)).all()]
    names = {a["id"]: a["name"] for a in accs}
    matches, _ = resolve(rows, accs)
    by_phone: dict[str, int] = {}
    for ph, aid in s.exec(select(SourceRecord.phone, SourceRecord.account_id).where(SourceRecord.phone.is_not(None))).all():  # type: ignore[union-attr]
        if aid:
            by_phone[_digits(ph)] = aid
    out = []
    for rec, m in zip(rows, matches, strict=True):
        aid, conf, rule = m.account_id, m.confidence, m.rule
        if aid is None and rec.get("phone") and _digits(rec["phone"]) in by_phone:
            aid, conf, rule = by_phone[_digits(rec["phone"])], 0.93, "phone_match"
        out.append({**rec, "account_id": aid, "account": names.get(aid) if aid else None, "confidence": conf, "rule": rule,
                    "outcome": "new" if aid is None else ("review" if rule == "review_queue" else "matched")})
    committed = 0
    if body.commit:
        if not p.can("data:write"):
            raise HTTPException(403, "only a data steward can commit an import")
        div = SYSTEMS[body.system]["divisions"][0]
        for r in out:
            s.add(SourceRecord(division_code=div, system=body.system, raw_name=r["raw_name"], raw_gstin=r.get("raw_gstin"),
                               phone=r.get("phone"), pincode=(r.get("pincode") or "")[:6] or None, city=r.get("city"),
                               account_id=r["account_id"] if r["outcome"] == "matched" else None,
                               match_confidence=r["confidence"], match_rule=r["rule"]))
            committed += 1
        from app.services import events

        events.record(s, "erp_import", body.system, p.name, p.role, "commit", after={"rows": committed})
        s.commit()
    c = Counter(r["outcome"] for r in out)
    rules = Counter(r["rule"] for r in out)
    return {"system": body.system, "mapping": mapping, "rows": len(out), "matched": c["matched"], "review": c["review"], "new": c["new"],
            "by_rule": dict(rules), "items": out[:300], "committed": committed,
            "accounts_touched": len({r["account_id"] for r in out if r["account_id"]})}


class WaIn(BaseModel):
    """Either the Meta Cloud API webhook body (``entry``) or a plain message."""
    entry: list[dict[str, Any]] | None = None
    phone: str | None = None
    account_id: int | None = None
    text: str | None = Field(default=None, max_length=2000)
    create: bool = False


def _wa_messages(body: WaIn) -> list[tuple[str | None, str, str | None]]:
    if body.text:
        return [(body.phone, body.text, None)]
    out = []
    for e in body.entry or []:
        for ch in e.get("changes", []):
            v = ch.get("value", {})
            names = {c.get("wa_id"): c.get("profile", {}).get("name") for c in v.get("contacts", [])}
            for m in v.get("messages", []):
                t = (m.get("text") or {}).get("body")
                if t:
                    out.append((m.get("from"), t[:2000], names.get(m.get("from"))))
    return out[:20]


@router.post("/whatsapp/webhook")
def whatsapp(body: WaIn, s: Session = Depends(get_session), p: Principal = Depends(require("capture"))) -> dict[str, Any]:
    msgs = _wa_messages(body)
    if not msgs:
        raise HTTPException(422, "no text messages in payload")
    phones: dict[str, int] = {}
    if any(ph for ph, _, _ in msgs):
        for ph, aid in s.exec(select(SourceRecord.phone, SourceRecord.account_id).where(SourceRecord.phone.is_not(None))).all():  # type: ignore[union-attr]
            if aid:
                phones[_digits(ph)] = aid
    results = []
    for ph, text, name in msgs:
        aid = body.account_id or phones.get(_digits(ph))
        acc = s.get(Account, aid) if aid else None
        if body.create and acc:
            from app.api.platform import capture as do_capture

            r = do_capture(CaptureIn(account_id=acc.id, text=text, create=True), s, p)
        else:
            r = {"parsed": cap.parse(text), "signal": None, "opportunity": None, "merged_into": None}
        results.append({"from": ph, "profile": name, "text": text, "account": {"id": acc.id, "name": acc.name, "city": acc.city} if acc else None,
                        "matched_by": "account_id" if body.account_id else ("phone" if acc else None), **r})
    return {"messages": results}


class Note(BaseModel):
    account_id: int | None = None
    text: str = Field(min_length=3, max_length=2000)
    author: str | None = None
    channel: Literal["call", "visit", "email", "whatsapp"] = "call"


class NotesIn(BaseModel):
    notes: list[Note] = Field(min_length=1, max_length=100)


@router.post("/crm/notes")
def crm_notes(body: NotesIn, s: Session = Depends(get_session), p: Principal = Depends(require("capture"))) -> dict[str, Any]:
    """Read a batch of CRM notes for buying intent. Read-only: nothing is written."""
    names = {a.id: a.name for a in s.exec(select(Account).where(Account.id.in_([n.account_id for n in body.notes if n.account_id]))).all()}  # type: ignore[union-attr]
    items, cats, comps, timing = [], Counter(), Counter(), Counter()
    for n in body.notes:
        x = cap.parse(n.text)
        for c in x["categories"]:
            cats[c["label"]] += 1
        if x["competitor"]:
            comps[x["competitor"].title()] += 1
        timing[x["timing"]] += 1
        items.append({"account_id": n.account_id, "account": names.get(n.account_id or -1), "author": n.author, "channel": n.channel,
                      "text": n.text, "categories": [c["label"] for c in x["categories"]][:6], "divisions": sorted({c["division"] for c in x["categories"]}),
                      "quantities": x["quantities"], "timing": x["timing"], "competitor": x["competitor"], "strength": x["strength"],
                      "solutions": [sol["name"] for sol in x["solutions"]]})
    return {"items": items, "categories": cats.most_common(10), "competitors": comps.most_common(), "timing": dict(timing),
            "actionable": sum(1 for i in items if i["strength"] >= 0.6)}
