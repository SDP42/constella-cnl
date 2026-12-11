"""Governance: configurable business rules and the entity-level change history."""

from __future__ import annotations

from datetime import date
from typing import Any

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlmodel import Session

from app.core.db import get_session
from app.core.security import Principal, require
from app.services import events, rules

router = APIRouter(prefix="/api", tags=["governance"])


class RuleIn(BaseModel):
    value: float
    effective_from: date | None = None  # default: today on the demo clock
    note: str = Field(min_length=3, max_length=300)  # why the rule changed is mandatory


@router.get("/rules")
def list_rules(s: Session = Depends(get_session), _: Principal = Depends(require("read:all"))) -> list[dict[str, Any]]:
    """Every configurable rule with the value in force today, its default and all dated versions."""
    return rules.listing(s)


@router.post("/rules/{key}")
def change_rule(key: str, body: RuleIn, s: Session = Depends(get_session),
                p: Principal = Depends(require("rules:write"))) -> dict[str, Any]:
    """Adds a new dated version of a rule. The previous version is closed, never edited or deleted."""
    return rules.set_rule(s, key, body.value, body.effective_from, p.name, p.role, body.note).model_dump()


@router.get("/events")
def list_events(entity: str | None = None, entity_id: str | None = None,
                limit: int = Query(50, ge=1, le=500), offset: int = Query(0, ge=0),
                s: Session = Depends(get_session), _: Principal = Depends(require("events:read"))) -> dict[str, Any]:
    """Entity change history, newest first. Paginated: ``{items, total, limit, offset}``."""
    return events.history(s, entity, entity_id, limit, offset)
