"""MarginLeak API: expected vs realised gross profit exceptions and reviewer outcomes."""

from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlmodel import Session

from app.core.db import get_session
from app.core.security import Principal, require
from app.services import marginleak as M
from app.services.scope import visible_account_ids

router = APIRouter(prefix="/api/margin", tags=["marginleak"])


@router.get("/exceptions")
def exceptions(reason: str | None = None, unreviewed: bool = False, limit: int = Query(50, ge=1, le=500),
               offset: int = Query(0, ge=0), s: Session = Depends(get_session),
               p: Principal = Depends(require("margin:read"))) -> dict[str, Any]:
    d = M.exceptions(s, visible_account_ids(s, p))
    items = d["items"]
    if reason:
        items = [x for x in items if any(r["code"] == reason for r in x["reasons"])]
    if unreviewed:
        items = [x for x in items if not x["review"]]
    return {**d, "items": items[offset:offset + limit], "total": len(items), "limit": limit, "offset": offset}


class ReviewIn(BaseModel):
    key: str = Field(max_length=80)
    outcome: Literal["explained", "action_needed"]
    note: str = Field(min_length=5, max_length=500)


@router.post("/exceptions/review")
def review(body: ReviewIn, s: Session = Depends(get_session), p: Principal = Depends(require("margin:review"))) -> dict[str, Any]:
    return M.review(s, body.key, body.outcome, body.note, p.name, p.role, visible_account_ids(s, p))
