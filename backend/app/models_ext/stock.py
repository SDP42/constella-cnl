"""StockSense tables: where stock sits, what is free, and which SKUs may replace which.

``sku_compatibility`` is the only source of substitutes. A substitute is never inferred from the category alone:
someone (or, in the demo, a labelled catalogue rule) must have recorded the pair.
"""

from datetime import date

from pydantic import NaiveDatetime
from sqlalchemy import UniqueConstraint
from sqlmodel import Field

from app.models_ext.platform import Provenance


class Warehouse(Provenance, table=True):
    code: str = Field(primary_key=True)  # e.g. WH-MUM
    name: str
    city: str
    region: str = Field(index=True)


class StockLevel(Provenance, table=True):
    __tablename__ = "stock_level"
    __table_args__ = (UniqueConstraint("warehouse_code", "sku", name="uq_stock_level_wh_sku"),)

    id: int | None = Field(default=None, primary_key=True)
    warehouse_code: str = Field(foreign_key="warehouse.code", index=True)
    sku: str = Field(foreign_key="product.sku", index=True)
    on_hand: int = 0
    reserved: int = 0  # promised to open orders; not free to sell
    inbound: int = 0  # on an open purchase order
    inbound_eta: date | None = None  # only when the PO carries a confirmed date; None = unknown
    as_of: NaiveDatetime  # when this snapshot was taken


class SkuCompatibility(Provenance, table=True):
    __tablename__ = "sku_compatibility"
    __table_args__ = (UniqueConstraint("sku", "substitute_sku", name="uq_sku_compat_pair"),)

    id: int | None = Field(default=None, primary_key=True)
    sku: str = Field(foreign_key="product.sku", index=True)
    substitute_sku: str = Field(foreign_key="product.sku", index=True)
    relation: str  # equivalent | upgrade | downgrade
    validated_by: str
    note: str | None = None
