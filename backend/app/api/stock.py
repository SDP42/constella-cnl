"""StockSense API: stock levels, shortages, validated substitutes and compatibility records."""

from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from app.core.db import get_session
from app.core.security import Principal, require
from app.models import Product, SkuCompatibility
from app.services import events
from app.services import stock as S
from app.state import state

router = APIRouter(prefix="/api/stock", tags=["stocksense"])


@router.get("/levels")
def levels(sku: str | None = None, category: str | None = None, warehouse: str | None = None,
           state_filter: str | None = Query(None, alias="state"), limit: int = Query(50, ge=1, le=1000),
           offset: int = Query(0, ge=0), s: Session = Depends(get_session),
           _: Principal = Depends(require("stock:read"))) -> dict[str, Any]:
    """Free stock and days of cover per SKU and warehouse. ``state``: out | low | healthy | overstock | no_recent_demand."""
    return S.levels(s, sku, category, warehouse, state_filter, limit, offset)


@router.get("/shortages")
def shortages(limit: int = Query(30, ge=1, le=200), s: Session = Depends(get_session),
              _: Principal = Depends(require("stock:read"))) -> dict[str, Any]:
    """SKUs out or low at a hub, and open opportunity value whose quoted SKU is out across the network."""
    return S.shortages(s, limit)


@router.get("/substitutes/{sku}")
def substitutes(sku: str, qty: int = Query(1, ge=1, le=100000), region: str | None = None,
                s: Session = Depends(get_session), _: Principal = Depends(require("stock:read"))) -> dict[str, Any]:
    """Validated substitutes for a SKU (from ``sku_compatibility`` only), feasible ones first."""
    p = s.get(Product, sku)
    if not p:
        raise HTTPException(404, "unknown SKU")
    return {"sku": sku, "name": p.name, "availability": S.availability(s, sku, qty, region),
            "substitutes": S.substitutes(s, sku, qty, region)}


class CompatIn(BaseModel):
    sku: str
    substitute_sku: str
    relation: Literal["equivalent", "upgrade", "downgrade"]
    note: str = Field(min_length=3, max_length=300)  # what was checked (spec sheet, brand confirmation, ...)


@router.post("/compatibility")
def add_compatibility(body: CompatIn, s: Session = Depends(get_session),
                      p: Principal = Depends(require("data:write"))) -> dict[str, Any]:
    """Record a validated substitute pair. Only data stewards may validate compatibility."""
    if body.sku == body.substitute_sku:
        raise HTTPException(422, "a SKU cannot substitute itself")
    a, b = s.get(Product, body.sku), s.get(Product, body.substitute_sku)
    if not a or not b:
        raise HTTPException(404, "unknown SKU")
    if a.category != b.category:
        raise HTTPException(422, "substitutes must be in the same product category")
    if s.exec(select(SkuCompatibility).where(SkuCompatibility.sku == body.sku,
                                             SkuCompatibility.substitute_sku == body.substitute_sku)).first():
        raise HTTPException(409, "this pair is already recorded")
    row = SkuCompatibility(sku=body.sku, substitute_sku=body.substitute_sku, relation=body.relation,
                           validated_by=f"{p.name} ({p.role})", note=body.note, source="manual", is_synthetic=False,
                           created_at=state.now, created_by=p.name)
    s.add(row)
    s.flush()
    events.record(s, "sku_compatibility", row.id, p.name, p.role, "created", after=row.model_dump(mode="json"), note=body.note)
    s.commit()
    s.refresh(row)
    return row.model_dump()
