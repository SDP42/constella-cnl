"""ServicePulse API: installed base with warranty, AMC and replacement candidates, service tickets."""

from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from app.core.db import get_session
from app.core.security import Principal, current_principal, require
from app.models import Account, InstalledAsset, ServiceTicket
from app.services import events, ops
from app.services import servicepulse as SP
from app.services.scope import check_account, visible_account_ids
from app.state import state

router = APIRouter(prefix="/api/service", tags=["servicepulse"])


@router.get("/summary")
def summary(s: Session = Depends(get_session), p: Principal = Depends(require("service:read"))) -> dict[str, Any]:
    return SP.summary(s, visible_account_ids(s, p))


@router.get("/candidates")
def candidates(kind: Literal["amc", "replacement"] | None = None, limit: int = Query(50, ge=1, le=500),
               offset: int = Query(0, ge=0), s: Session = Depends(get_session),
               p: Principal = Depends(require("service:read"))) -> dict[str, Any]:
    """AMC and replacement candidates with reasons, value and expected gross profit. Paginated."""
    rows = SP.candidates(s, visible_account_ids(s, p), kind)
    return {"items": rows[offset:offset + limit], "total": len(rows), "limit": limit, "offset": offset}


class CandidateIn(BaseModel):
    account_id: int
    key: str = Field(pattern=r"^(amc|replace):[a-z_]+$")


@router.post("/candidates/opportunity")
def to_opportunity(body: CandidateIn, s: Session = Depends(get_session),
                   p: Principal = Depends(require("service:act"))) -> dict[str, Any]:
    """Turn a candidate into a routed opportunity (owner, assists, SLA). Refuses duplicates."""
    check_account(s, p, body.account_id)
    o = SP.create_opportunity(s, body.account_id, body.key, p.name)
    events.record(s, "opportunity", o.id, p.name, p.role, "created", after={"origin": "ServicePulse", "key": body.key})
    s.commit()
    s.refresh(o)
    return ops.serialize(o, s.get(Account, o.account_id), ops.rep_map(s))


@router.get("/assets")
def assets(account_id: int, s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> list[dict[str, Any]]:
    """A partner's installed base with warranty end and whether that date is recorded or estimated."""
    check_account(s, p, account_id)
    out = []
    for a in s.exec(select(InstalledAsset).where(InstalledAsset.account_id == account_id)).all():
        end, basis = SP.warranty(a)
        out.append({**a.model_dump(), "warranty_end": end, "warranty_basis": basis,
                    "in_warranty": end >= state.now.date()})
    return sorted(out, key=lambda x: x["warranty_end"])


@router.get("/tickets")
def tickets(status: str | None = None, account_id: int | None = None, limit: int = Query(50, ge=1, le=500),
            offset: int = Query(0, ge=0), s: Session = Depends(get_session),
            p: Principal = Depends(current_principal)) -> dict[str, Any]:
    ids = visible_account_ids(s, p)
    q = select(ServiceTicket)
    if ids is not None:
        q = q.where(ServiceTicket.account_id.in_(list(ids)))
    if account_id:
        q = q.where(ServiceTicket.account_id == account_id)
    if status:
        q = q.where(ServiceTicket.status == status)
    rows = s.exec(q.order_by(ServiceTicket.opened_at.desc())).all()
    names = {a.id: a.name for a in s.exec(select(Account)).all()}
    items = [{**t.model_dump(), "account": names.get(t.account_id, "")} for t in rows]
    return {"items": items[offset:offset + limit], "total": len(items), "limit": limit, "offset": offset}


class TicketIn(BaseModel):
    asset_id: int
    category: Literal["fault", "installation", "preventive", "complaint"]
    severity: Literal["low", "medium", "high"] = "medium"
    summary: str = Field(min_length=5, max_length=500)


@router.post("/tickets")
def open_ticket(body: TicketIn, s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    """Partners and CNL staff record a service issue against an installed asset."""
    a = s.get(InstalledAsset, body.asset_id)
    if not a:
        raise HTTPException(404, "asset not found")
    check_account(s, p, a.account_id)
    t = ServiceTicket(asset_id=a.id, account_id=a.account_id, category=body.category, severity=body.severity,
                      summary=body.summary, opened_at=state.now, source="manual", is_synthetic=False,
                      created_at=state.now, created_by=p.name)
    s.add(t)
    s.flush()
    events.record(s, "service_ticket", t.id, p.name, p.role, "created", after=t.model_dump(mode="json"))
    s.commit()
    s.refresh(t)
    return t.model_dump()


class TicketUpdate(BaseModel):
    status: Literal["open", "in_progress", "resolved"]
    resolution: str | None = Field(default=None, max_length=500)


@router.patch("/tickets/{tid}")
def update_ticket(tid: int, body: TicketUpdate, s: Session = Depends(get_session),
                  p: Principal = Depends(require("service:act"))) -> dict[str, Any]:
    t = s.get(ServiceTicket, tid)
    if not t:
        raise HTTPException(404, "ticket not found")
    check_account(s, p, t.account_id)
    if body.status == "resolved" and not body.resolution:
        raise HTTPException(422, "a resolved ticket needs a resolution note")
    before = {"status": t.status, "resolution": t.resolution}
    t.status, t.resolution, t.updated_at = body.status, body.resolution or t.resolution, state.now
    t.closed_at = state.now if body.status == "resolved" else None
    s.add(t)
    events.record(s, "service_ticket", t.id, p.name, p.role, "updated", before=before,
                  after={"status": t.status, "resolution": t.resolution})
    s.commit()
    s.refresh(t)
    return t.model_dump()
