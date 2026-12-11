"""Atlas: aggregate views for the visual instruments (revenue river, partner DNA).

Everything is a GROUP BY in SQLite returning a few hundred numbers at most, so it fits the free tier.
"""

from __future__ import annotations

from collections import defaultdict
from datetime import date, timedelta
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlmodel import Session, func, select

from app.core.db import get_session
from app.core.security import Principal, current_principal
from app.data import catalog as C
from app.models import OPEN_STATUSES, Account, Interaction, Opportunity, OppStatus, Transaction
from app.services import capture as cap
from app.services.scope import check_account, visible_account_ids
from app.state import state

router = APIRouter(prefix="/api/atlas", tags=["atlas"])


@router.get("/river")
def river(months: int = 12, s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    """Revenue and margin flowing division → partner type → region over the last N months, within the seat's scope."""
    if p.role == "partner":
        raise HTTPException(403, "staff only")
    since = state.now.date() - timedelta(days=30 * max(1, min(months, 24)))
    q = (select(Transaction.division_code, Account.account_type, Account.region, func.sum(Transaction.amount), func.sum(Transaction.gross_margin), func.count(func.distinct(Account.id)))
         .join(Account, Account.id == Transaction.account_id).where(Transaction.tx_date >= since)
         .group_by(Transaction.division_code, Account.account_type, Account.region))
    ids = visible_account_ids(s, p)
    if ids is not None:
        q = q.where(Transaction.account_id.in_(list(ids)))  # type: ignore[union-attr]
    flows = [{"division": d, "type": getattr(t, "value", t), "region": r, "amount": round(a or 0), "margin": round(m or 0), "partners": n} for d, t, r, a, m, n in s.exec(q).all()]
    # monthly pulse per division for the sparkline under each source
    mq = (select(func.strftime("%Y-%m", Transaction.tx_date), Transaction.division_code, func.sum(Transaction.amount))
          .where(Transaction.tx_date >= since).group_by(func.strftime("%Y-%m", Transaction.tx_date), Transaction.division_code))
    if ids is not None:
        mq = mq.where(Transaction.account_id.in_(list(ids)))  # type: ignore[union-attr]
    pulse: dict[str, dict[str, float]] = defaultdict(dict)
    for ym, d, a in s.exec(mq).all():
        pulse[d][ym] = round(a or 0)
    return {"since": since.isoformat(), "flows": flows, "pulse": pulse, "divisions": {d["code"]: d["name"] for d in C.DIVISIONS}}


@router.get("/dna/{aid}")
def dna(aid: int, s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    """A partner's buying fingerprint: spend by category for each of the last 12 months, against what its peers buy."""
    check_account(s, p, aid)
    acc = s.get(Account, aid)
    if not acc:
        raise HTTPException(404, "account not found")
    since = state.now.date() - timedelta(days=365)
    ym = func.strftime("%Y-%m", Transaction.tx_date)
    cells = [{"category": c, "month": m, "amount": round(a or 0)} for c, m, a in
             s.exec(select(Transaction.category, ym, func.sum(Transaction.amount)).where(Transaction.account_id == aid, Transaction.tx_date >= since)
                    .group_by(Transaction.category, ym)).all()]
    peers = s.exec(select(Account.id).where(Account.account_type == acc.account_type, Account.vertical == acc.vertical, Account.id != aid)).all()
    pen: dict[str, float] = {}
    if peers:
        rows = s.exec(select(Transaction.category, func.count(func.distinct(Transaction.account_id)))
                      .where(Transaction.account_id.in_(peers), Transaction.tx_date >= since).group_by(Transaction.category)).all()  # type: ignore[union-attr]
        pen = {c: round(n / len(peers), 3) for c, n in rows}
    mine = {c["category"] for c in cells}
    cats = sorted(set(pen) | mine, key=lambda c: (C.CATEGORIES.get(c, {}).get("div", "Z"), c))
    genes = [{"category": c, "label": C.CATEGORIES.get(c, {}).get("label", c), "division": C.CATEGORIES.get(c, {}).get("div"),
              "peer_share": pen.get(c, 0.0), "has": c in mine} for c in cats]
    missing = sorted([g for g in genes if not g["has"] and g["peer_share"] >= 0.3], key=lambda g: -g["peer_share"])
    months = [(state.now.date().replace(day=1) - timedelta(days=30 * i)).strftime("%Y-%m") for i in range(11, -1, -1)]
    return {"account": {"id": acc.id, "name": acc.name, "type": getattr(acc.account_type, "value", acc.account_type), "vertical": acc.vertical, "city": acc.city},
            "months": months, "genes": genes, "cells": cells, "missing": missing[:6], "peers": len(peers)}


@router.get("/sky-timeline")
def sky_timeline(s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    """Monthly CNL spend per partner for the last 12 months: drives the time-machine playback on the partner sky."""
    if p.role == "partner":
        raise HTTPException(403, "staff only")
    months = [(state.now.date().replace(day=1) - timedelta(days=30 * i)).strftime("%Y-%m") for i in range(11, -1, -1)]
    since = state.now.date() - timedelta(days=365)
    ym = func.strftime("%Y-%m", Transaction.tx_date)
    q = select(Transaction.account_id, ym, func.sum(Transaction.amount)).where(Transaction.tx_date >= since).group_by(Transaction.account_id, ym)
    ids = visible_account_ids(s, p)
    if ids is not None:
        q = q.where(Transaction.account_id.in_(list(ids)))  # type: ignore[union-attr]
    idx = {m: i for i, m in enumerate(months)}
    series: dict[int, list[int]] = {}
    for aid, m, a in s.exec(q).all():
        if m in idx:
            series.setdefault(aid, [0] * 12)[idx[m]] = round(a or 0)
    return {"months": months, "series": series}


# ------------------------------------------------------------------ deal weather
def _acc_scope(s: Session, p: Principal) -> dict[int, Account]:
    ids = visible_account_ids(s, p)
    q = select(Account)
    if ids is not None:
        q = q.where(Account.id.in_(list(ids)))  # type: ignore[union-attr]
    return {a.id: a for a in s.exec(q).all()}


def _open(s: Session, accs: dict[int, Account]) -> list[Opportunity]:
    return [o for o in s.exec(select(Opportunity).where(Opportunity.status.in_(list(OPEN_STATUSES)))).all() if o.account_id in accs]  # type: ignore[attr-defined]


@router.get("/weather")
def weather(s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    """Each region's quarter as weather: forecast against the run-rate, slipping deals as rain, competitor quotes as wind."""
    if p.role == "partner":
        raise HTTPException(403, "staff only")
    accs = _acc_scope(s, p)
    now = state.now
    q90 = now.date() - timedelta(days=90)
    rev = dict(s.exec(select(Account.region, func.sum(Transaction.amount)).join(Account, Account.id == Transaction.account_id)
                      .where(Transaction.tx_date >= q90, Transaction.account_id.in_(list(accs))).group_by(Account.region)).all())  # type: ignore[union-attr]
    regions: dict[str, dict[str, Any]] = {}
    for r in sorted({a.region for a in accs.values()}):
        regions[r] = {"region": r, "target": round(rev.get(r, 0) or 0), "forecast": 0.0, "won": 0.0, "open": 0, "slipping": 0, "slip_value": 0.0, "wind": 0, "storms": []}
    for o in _open(s, accs):
        g = regions[accs[o.account_id].region]
        g["open"] += 1
        g["forecast"] += o.probability * o.est_value
        late = (o.due_by and o.due_by < now) or o.escalation_level >= 2  # escalated twice: the SLA has been missed more than once
        if late:
            g["slipping"] += 1
            g["slip_value"] += o.est_value
            g["storms"].append({"id": o.id, "title": o.title, "account": accs[o.account_id].name, "value": o.est_value, "probability": o.probability,
                                "why": "past due" if o.due_by and o.due_by < now else f"escalated ×{o.escalation_level}"})
    for o in s.exec(select(Opportunity).where(Opportunity.status == OppStatus.WON, Opportunity.closed_at >= now - timedelta(days=90))).all():
        if o.account_id in accs:
            regions[accs[o.account_id].region]["won"] += o.closed_value or o.est_value
    for aid, note in s.exec(select(Interaction.account_id, Interaction.note).where(Interaction.ts >= now - timedelta(days=60))).all():
        if aid in accs and any(c in note.lower() for c in cap.COMPETITORS):
            regions[accs[aid].region]["wind"] += 1
    out = []
    for g in regions.values():
        cover = (g["forecast"] + g["won"]) / max(1, g["target"] * 0.5)  # new business must replace about half a quarter's run-rate
        rain = g["slipping"] / max(1, g["open"])
        sky = "sunny" if cover >= 1.1 and rain < 0.2 else "partly" if cover >= 0.85 else "rain" if cover >= 0.6 else "storm"
        if sky in ("sunny", "partly") and rain >= 0.3:
            sky = "rain"
        g.update(forecast=round(g["forecast"]), won=round(g["won"]), slip_value=round(g["slip_value"]), coverage=round(cover, 2), rain=round(rain, 2), sky=sky,
                 storms=sorted(g["storms"], key=lambda x: -x["value"])[:4])
        out.append(g)
    return {"regions": out, "as_of": now.isoformat()}


# ------------------------------------------------------------------ what-if dial
@router.get("/whatif")
def whatif(discount: float = Query(0.0, ge=0, le=0.15), credit: float = Query(1.0, ge=0.5, le=2.0), effort: float = Query(0.5, ge=0, le=1),
           s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    """What the open pipeline is worth if CNL changes discount, credit limits or rep effort. A transparent toy model, not a forecast."""
    if p.role == "partner":
        raise HTTPException(403, "staff only")
    accs = _acc_scope(s, p)
    opps = [(o.est_value, o.est_margin, o.probability, max(0.0, (accs[o.account_id].credit_limit or 0) - (accs[o.account_id].credit_used or 0))) for o in _open(s, accs)]
    floor = 0.025

    def run(dc: float, cr: float, ef: float) -> dict[str, float]:
        rev = mar = fits = breach = 0.0
        for v, m, pr, head in opps:
            if v > max(0, head) * cr:
                continue
            fits += 1
            p2 = min(0.95, pr * (1 + 3.0 * dc) * (0.75 + 0.5 * ef))
            m2 = m - dc * v
            if m2 / max(1, v) < floor:
                breach += 1
            rev += p2 * v
            mar += p2 * m2
        return {"revenue": round(rev), "margin": round(mar), "deals": int(fits), "breaches": int(breach)}

    base, now = run(0, 1, 0.5), run(discount, credit, effort)
    curve = [{"discount": round(d / 100, 2), **run(d / 100, credit, effort)} for d in range(0, 16)]
    best = max(curve, key=lambda c: c["margin"])
    return {"base": base, "scenario": now, "curve": curve, "sweet_spot": best["discount"], "open_deals": len(opps),
            "model": {"win_lift_per_point": 0.03, "effort_range": [0.75, 1.25], "margin_floor": floor}}


# ------------------------------------------------------------------ fading partners
@router.get("/fading")
def fading(limit: int = Query(30, ge=1, le=100), s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    """Partners quietly drifting away: spend falling, orders spacing out, conversations going quiet."""
    if p.role == "partner":
        raise HTTPException(403, "staff only")
    accs = _acc_scope(s, p)
    today = state.now.date()
    d90, d180 = today - timedelta(days=90), today - timedelta(days=180)
    ids = list(accs)
    recent = dict(s.exec(select(Transaction.account_id, func.sum(Transaction.amount)).where(Transaction.tx_date >= d90, Transaction.account_id.in_(ids)).group_by(Transaction.account_id)).all())  # type: ignore[union-attr]
    prior = dict(s.exec(select(Transaction.account_id, func.sum(Transaction.amount)).where(Transaction.tx_date >= d180, Transaction.tx_date < d90, Transaction.account_id.in_(ids)).group_by(Transaction.account_id)).all())  # type: ignore[union-attr]
    last = dict(s.exec(select(Transaction.account_id, func.max(Transaction.tx_date)).where(Transaction.account_id.in_(ids)).group_by(Transaction.account_id)).all())  # type: ignore[union-attr]
    t60 = state.now - timedelta(days=60)
    talk_now = dict(s.exec(select(Interaction.account_id, func.count()).where(Interaction.ts >= t60).group_by(Interaction.account_id)).all())
    talk_before = dict(s.exec(select(Interaction.account_id, func.count()).where(Interaction.ts >= t60 - timedelta(days=60), Interaction.ts < t60).group_by(Interaction.account_id)).all())
    rows = []
    dark = {"count": 0, "lost": 0}
    for aid, a in accs.items():
        pr, rc = prior.get(aid) or 0, recent.get(aid) or 0
        if pr < 50_000:
            continue
        drop = 1 - rc / pr
        if drop >= 0.9:  # already gone dark: a win-back case, not an early warning
            dark["count"] += 1
            dark["lost"] += round(pr - rc)
            continue
        lt = last.get(aid)
        idle = (today - (lt if not isinstance(lt, str) else date.fromisoformat(lt))).days if lt else 365
        quiet = (talk_before.get(aid, 0) - talk_now.get(aid, 0))
        score = max(0.0, drop) * 0.55 + min(1.0, idle / 120) * 0.3 + (0.15 if quiet > 0 else 0)
        if score < 0.35:
            continue
        why = []
        if drop > 0.1:
            why.append(f"spend down {round(drop * 100)}% vs the previous 90 days")
        if idle > 45:
            why.append(f"no order for {idle} days")
        if quiet > 0:
            why.append(f"{quiet} fewer conversations than the 60 days before")
        rows.append({"id": aid, "name": a.name, "city": a.city, "region": a.region, "tier": a.tier, "score": round(score, 3), "drop": round(drop, 3),
                     "idle_days": idle, "prior_90": round(pr), "recent_90": round(rc), "at_stake": round(pr - rc), "why": why})
    rows.sort(key=lambda r: -r["score"])
    top = rows[:limit]
    months = [(today.replace(day=1) - timedelta(days=30 * i)).strftime("%Y-%m") for i in range(11, -1, -1)]
    ym = func.strftime("%Y-%m", Transaction.tx_date)
    spark: dict[int, list[int]] = {r["id"]: [0] * 12 for r in top}
    if top:
        for aid, m, amt in s.exec(select(Transaction.account_id, ym, func.sum(Transaction.amount)).where(Transaction.account_id.in_(list(spark)), Transaction.tx_date >= today - timedelta(days=365)).group_by(Transaction.account_id, ym)).all():  # type: ignore[union-attr]
            if m in months:
                spark[aid][months.index(m)] = round(amt or 0)
    for r in top:
        r["spark"] = spark[r["id"]]
    return {"items": top, "total_flagged": len(rows), "at_stake": round(sum(r["at_stake"] for r in rows)), "months": months, "gone_dark": dark}


# ------------------------------------------------------------------ competitor radar
RIVAL_ITEMS = {"interactive panels": "Interactive panels", "monitors": "Monitors", "cctv": "CCTV & security", "wifi": "Networking", "air purifiers": "Air purifiers",
               "ssd": "Storage", "projectors": "Projectors", "action cams": "Cameras", "laptops": "Laptops", "digital boards": "Interactive panels"}
NAMES = {"redington": "Redington", "ingram": "Ingram Micro", "savex": "Savex", "rashi": "Rashi Peripherals", "supertron": "Supertron", "tech data": "Tech Data", "amazon business": "Amazon Business"}


@router.get("/competitors")
def competitors(s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    """Who else partners are talking to, read from conversation notes and captured signals: by region, by product and over time."""
    if p.role == "partner":
        raise HTTPException(403, "staff only")
    accs = _acc_scope(s, p)
    since = state.now - timedelta(days=365)
    grid: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    cats: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    monthly: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    recent: list[dict[str, Any]] = []
    rows = s.exec(select(Interaction.account_id, Interaction.note, Interaction.ts, Interaction.channel).where(Interaction.ts >= since).order_by(Interaction.ts.desc())).all()  # type: ignore[attr-defined]
    for aid, note, ts, ch in rows:
        if aid not in accs:
            continue
        low = note.lower()
        hit = next((c for c in cap.COMPETITORS if c in low), None)
        if not hit:
            continue
        name = NAMES.get(hit, hit.title())
        grid[name][accs[aid].region] += 1
        monthly[name][ts.strftime("%Y-%m")] += 1
        found = {lab for kw, lab in RIVAL_ITEMS.items() if kw in low}
        for c in found or {"Unspecified"}:
            cats[name][c] += 1
        if len(recent) < 12:
            recent.append({"account_id": aid, "account": accs[aid].name, "region": accs[aid].region, "competitor": name, "note": note[:200], "ts": ts.isoformat(), "channel": ch})
    regions = sorted({a.region for a in accs.values()})
    total = {k: sum(v.values()) for k, v in grid.items()}
    return {"regions": regions, "grid": {k: dict(v) for k, v in grid.items()}, "total": dict(sorted(total.items(), key=lambda x: -x[1])),
            "categories": {k: sorted(v.items(), key=lambda x: -x[1])[:5] for k, v in cats.items()},
            "monthly": {k: dict(v) for k, v in monthly.items()}, "recent": recent}
