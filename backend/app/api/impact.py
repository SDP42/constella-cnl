"""Impact twin API: identified potential across the Phase 2b features, per lever, city and hub."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends
from sqlmodel import Session

from app.core.db import get_session
from app.core.security import Principal, current_principal
from app.services import impact
from app.services.scope import visible_account_ids

router = APIRouter(prefix="/api/impact", tags=["impact"])


@router.get("")
def overview(s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    """Scoped like every other page: a rep sees the potential in their territory. Partners cannot call this."""
    return impact.build(s, visible_account_ids(s, p))
