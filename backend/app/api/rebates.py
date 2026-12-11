"""RebateIQ API: schemes, accruals, missed claims, claims workflow and scheme ROI."""

from __future__ import annotations

from datetime import date
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from app.core.db import get_session
from app.core.security import Principal, current_principal, require
from app.models import Account, RebateClaim
from app.services import rebateiq as R
from app.services.scope import check_account, visible_account_ids

router = APIRouter(prefix="/api/rebates", tags=["rebateiq"])


@router.get("/schemes")
def schemes(s: Session = Depends(get_session), _: Principal = Depends(require("rebates:read"))) -> dict[str, Any]:
    """Active schemes with slabs, plus last closed quarter's ROI (before/after, not causal)."""
    return {"schemes": R.load_schemes(s), "roi": R.scheme_roi(s), "current_quarter": R.quarter_of(R.state.now.date())}


@router.get("/accruals")
def accruals(quarter: Literal["current", "previous"] = "current", limit: int = Query(50, ge=1, le=1000),
             offset: int = Query(0, ge=0), s: Session = Depends(get_session),
             p: Principal = Depends(require("rebates:read"))) -> dict[str, Any]:
    period = None if quarter == "current" else R.closed_quarters(1)[0]
    rows = R.accruals(s, visible_account_ids(s, p), period)
    return {"items": rows[offset:offset + limit], "total": len(rows), "limit": limit, "offset": offset,
            "accrued_total": sum(r["accrued"] for r in rows)}


@router.get("/missed")
def missed(limit: int = Query(50, ge=1, le=1000), offset: int = Query(0, ge=0), s: Session = Depends(get_session),
           p: Principal = Depends(require("rebates:read"))) -> dict[str, Any]:
    """Eligible partner-quarters with no claim yet (closed quarters only)."""
    rows = R.missed(s, visible_account_ids(s, p))
    return {"items": rows[offset:offset + limit], "total": len(rows), "limit": limit, "offset": offset,
            "unclaimed_total": sum(r["accrued"] for r in rows)}


class RemindIn(BaseModel):
    scheme_id: str
    account_id: int
    period_start: date


@router.post("/missed/remind")
def remind(body: RemindIn, s: Session = Depends(get_session), p: Principal = Depends(require("rebates:read"))) -> dict[str, Any]:
    check_account(s, p, body.account_id)
    return R.remind(s, body.scheme_id, body.account_id, body.period_start, p.name, p.role)


@router.get("/mine")
def mine(s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    """A partner's own view: running-quarter progress, unclaimed rebates and claims."""
    if p.role != "partner" or not p.account_id:
        raise HTTPException(403, "partner workspace only")
    ids = {p.account_id}
    claims = s.exec(select(RebateClaim).where(RebateClaim.account_id == p.account_id)).all()
    schemes = R.load_schemes(s)
    running = R.accruals(s, ids)
    have = {r["scheme_id"] for r in running}
    start, end = R.quarter_of(R.state.now.date())
    for sc in schemes:  # schemes with no purchase yet this quarter: show the distance to the first slab
        if sc["id"] not in have and sc["slabs"]:
            thr, rate = sc["slabs"][0]
            running.append({"scheme_id": sc["id"], "scheme": sc["name"], "brand": sc["brand"], "account_id": p.account_id,
                            "period_start": start, "period_end": end, "running": True, "turnover": 0, "rate": 0.0,
                            "accrued": 0, "next_threshold": thr, "next_rate": rate, "gap_to_next": round(thr),
                            "gain_at_next": round(thr * rate), "is_synthetic": sc.get("is_synthetic", True)})
    return {"running": running, "unclaimed": R.missed(s, ids), "claims": [c.model_dump() for c in claims],
            "slabs": {sc["id"]: sc["slabs"] for sc in schemes}}


@router.get("/claims")
def claims(status: str | None = None, limit: int = Query(50, ge=1, le=500), offset: int = Query(0, ge=0),
           s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    ids = visible_account_ids(s, p)
    q = select(RebateClaim)
    if ids is not None:
        q = q.where(RebateClaim.account_id.in_(list(ids)))
    if status:
        q = q.where(RebateClaim.status == status)
    rows = s.exec(q.order_by(RebateClaim.submitted_at.desc())).all()
    names = {a.id: a.name for a in s.exec(select(Account)).all()}
    items = [{**c.model_dump(), "account": names.get(c.account_id, "")} for c in rows]
    return {"items": items[offset:offset + limit], "total": len(items), "limit": limit, "offset": offset}


class ClaimIn(BaseModel):
    scheme_id: str
    period_start: date
    amount: float = Field(gt=0)
    account_id: int | None = None  # staff submitting on a partner's behalf; partners always claim for themselves
    note: str | None = Field(default=None, max_length=300)


@router.post("/claims")
def submit(body: ClaimIn, s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    """Submit a claim for a closed quarter. It is validated against CNL's own transactions; duplicates get 409."""
    aid = p.account_id if p.role == "partner" else body.account_id
    if not aid:
        raise HTTPException(422, "account_id is required")
    check_account(s, p, aid)
    return R.submit(s, body.scheme_id, aid, body.period_start, body.amount, p.name, p.role, body.note).model_dump()


class DecideIn(BaseModel):
    amount: float | None = Field(default=None, ge=0)
    note: str | None = Field(default=None, max_length=300)


@router.post("/claims/{cid}/{decision}")
def decide(cid: int, decision: Literal["approve", "reject", "pay"], body: DecideIn, s: Session = Depends(get_session),
           p: Principal = Depends(require("claims:approve"))) -> dict[str, Any]:
    """Human decision on a claim. Validation results inform it; nothing is approved automatically."""
    return R.decide(s, cid, decision, p.name, p.role, body.amount, body.note).model_dump()
