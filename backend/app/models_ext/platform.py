"""Shared platform tables used by every expansion feature.

* ``Provenance``   mixin: where a row came from, whether it is synthetic demo data, who made it and when.
* ``BusinessRule`` configurable commercial thresholds with effective dates and an approver, replacing
                   constants that used to live in Python code.
* ``EntityEvent``  entity-level audit trail: who changed which business object, with before / after values.
                   (``AuditLog`` records HTTP calls; this records business changes.)
"""

from datetime import date
from typing import Any

from pydantic import NaiveDatetime
from sqlalchemy import JSON, Column, UniqueConstraint
from sqlmodel import Field, SQLModel


class Provenance(SQLModel):
    """Columns every new business table carries (brief §7: provenance, synthetic labelling, timestamps)."""

    source: str = Field(default="manual", index=True)  # synthetic_demo | csv_upload | manual | erp | default
    is_synthetic: bool = Field(default=False, index=True)
    created_at: NaiveDatetime
    updated_at: NaiveDatetime | None = None
    created_by: str = "system"


class BusinessRule(Provenance, table=True):
    """One version of a rule. A change closes the current version and adds a new one; nothing is overwritten."""

    __tablename__ = "business_rule"
    __table_args__ = (UniqueConstraint("key", "effective_from", name="uq_business_rule_key_from"),)

    id: int | None = Field(default=None, primary_key=True)
    key: str = Field(index=True)  # e.g. dealdesk.margin_floor
    value: Any = Field(sa_column=Column(JSON, nullable=False))
    unit: str = ""  # ratio | days | inr
    description: str = ""
    effective_from: date
    effective_to: date | None = None  # None = open-ended
    approved_by: str
    note: str | None = None


class EntityEvent(SQLModel, table=True):
    __tablename__ = "entity_event"

    id: int | None = Field(default=None, primary_key=True)
    entity: str = Field(index=True)  # business_rule | deal_request | ...
    entity_id: str = Field(index=True)
    ts: NaiveDatetime = Field(index=True)
    actor: str
    role: str
    action: str  # created | updated | approved | rejected | ...
    before: dict[str, Any] | None = Field(default=None, sa_column=Column(JSON))
    after: dict[str, Any] | None = Field(default=None, sa_column=Column(JSON))
    note: str | None = None
