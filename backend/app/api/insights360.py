"""Partner health 360 and the morning brief."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session

from app.core.db import get_session
from app.core.security import Principal, current_principal
from app.services import brief, health360
from app.services.scope import check_account, visible_account_ids

router = APIRouter(prefix="/api", tags=["insights360"])


@router.get("/accounts/{aid}/health360")
def partner_health(aid: int, s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    """One explainable 0-100 score per partner, with its components and next actions. Staff only, scoped."""
    if p.role == "partner":
        raise HTTPException(403, "staff only")
    check_account(s, p, aid)
    return health360.score(s, aid)


@router.get("/brief")
def morning_brief(s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    """This seat's top three actions across the Phase 2b features."""
    return brief.build(s, p, visible_account_ids(s, p))
