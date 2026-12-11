"""ChannelGuard API: project registration, duplicate conflicts and human review."""

from __future__ import annotations

from datetime import date
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from app.core.db import get_session
from app.core.security import Principal, current_principal, require
from app.models import Account, ProjectRegistration, RegistrationConflict
from app.services import channelguard as G
from app.services.scope import check_account, visible_account_ids

router = APIRouter(prefix="/api/channel", tags=["channelguard"])

# what a partner may see of its own registration: never who it conflicts with
PARTNER_FIELDS = ("id", "end_customer", "city", "pincode", "solution_id", "categories", "est_value", "expected_close",
                  "description", "status", "protected_until", "decision_note", "created_at")


class RegistrationIn(BaseModel):
    end_customer: str = Field(min_length=3, max_length=160)
    end_customer_gstin: str | None = Field(default=None, pattern=r"^[0-9A-Z]{15}$")
    city: str = Field(min_length=2, max_length=60)
    pincode: str | None = Field(default=None, pattern=r"^\d{6}$")
    solution_id: str | None = None
    categories: list[str] = Field(default_factory=list, max_length=12)
    est_value: float = Field(gt=0, le=5e9)
    expected_close: date
    description: str = Field(min_length=5, max_length=600)
    partner_account_id: int | None = None  # staff registering on a partner's behalf


@router.post("/registrations")
def register(body: RegistrationIn, s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    """Register a project. Similar registrations by other partners send it to conflict review."""
    pid = p.account_id if p.role == "partner" else body.partner_account_id
    if not pid:
        raise HTTPException(422, "partner_account_id is required")
    check_account(s, p, pid)
    reg = G.register(s, pid, body.model_dump(exclude={"partner_account_id"}), p.name, p.role)
    d = reg.model_dump()
    return {k: d[k] for k in PARTNER_FIELDS} if p.role == "partner" else d


@router.get("/registrations")
def registrations(status: str | None = None, limit: int = Query(50, ge=1, le=500), offset: int = Query(0, ge=0),
                  s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    ids = visible_account_ids(s, p)
    q = select(ProjectRegistration)
    if ids is not None:
        q = q.where(ProjectRegistration.partner_account_id.in_(list(ids)))
    if status:
        q = q.where(ProjectRegistration.status == status)
    rows = s.exec(q.order_by(ProjectRegistration.created_at.desc())).all()
    if p.role == "partner":
        items = [{k: r.model_dump()[k] for k in PARTNER_FIELDS} for r in rows]
    else:
        names = {a.id: a.name for a in s.exec(select(Account)).all()}
        items = [{**r.model_dump(), "partner": names.get(r.partner_account_id, "")} for r in rows]
    return {"items": items[offset:offset + limit], "total": len(items), "limit": limit, "offset": offset}


class DecisionIn(BaseModel):
    note: str = Field(min_length=3, max_length=400)


@router.post("/registrations/{rid}/{decision}")
def decide(rid: int, decision: Literal["approve", "reject"], body: DecisionIn, s: Session = Depends(get_session),
           p: Principal = Depends(require("registration:review"))) -> dict[str, Any]:
    return G.decide(s, rid, decision, p.name, p.role, body.note).model_dump()


@router.get("/conflicts")
def conflicts(status: Literal["open", "resolved"] | None = "open", s: Session = Depends(get_session),
              p: Principal = Depends(require("registration:read"))) -> dict[str, Any]:
    """Conflicts with evidence for both sides. Reps see only conflicts touching accounts in their scope."""
    ids = visible_account_ids(s, p)
    q = select(RegistrationConflict)
    if status:
        q = q.where(RegistrationConflict.status == status)
    out = []
    for c in s.exec(q.order_by(RegistrationConflict.similarity.desc())).all():
        new, old = s.get(ProjectRegistration, c.registration_id), s.get(ProjectRegistration, c.other_registration_id)
        if ids is not None and new.partner_account_id not in ids and old.partner_account_id not in ids:
            continue
        out.append({**c.model_dump(), "new": G.evidence(s, new), "existing": G.evidence(s, old)})
    return {"items": out, "total": len(out)}


class ResolveIn(BaseModel):
    resolution: Literal["award_new", "award_existing", "allow_both", "reject_both"]
    note: str = Field(min_length=10, max_length=600)  # the commercial reason, not just "first come"


@router.post("/conflicts/{cid}/resolve")
def resolve(cid: int, body: ResolveIn, s: Session = Depends(get_session),
            p: Principal = Depends(require("registration:review"))) -> dict[str, Any]:
    return G.resolve(s, cid, body.resolution, p.name, p.role, body.note).model_dump()
