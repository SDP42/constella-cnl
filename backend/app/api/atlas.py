"""Atlas: aggregate views for the visual instruments (revenue river, partner DNA).

Everything is a GROUP BY in SQLite returning a few hundred numbers at most, so it fits the free tier.
"""

from __future__ import annotations

from collections import defaultdict
from datetime import timedelta
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, func, select

from app.core.db import get_session
from app.core.security import Principal, current_principal
from app.data import catalog as C
from app.models import Account, Transaction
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
