"""ChannelGuard tables: partner project registrations and detected conflicts between them.

Ownership is never decided by registration time alone: a conflict is always resolved by an authorised person,
and the decision, its reason and the evidence shown are kept.
"""

from datetime import date
from typing import Any

from pydantic import NaiveDatetime
from sqlalchemy import JSON, Column, UniqueConstraint
from sqlmodel import Field

from app.models_ext.platform import Provenance


class ProjectRegistration(Provenance, table=True):
    __tablename__ = "project_registration"

    id: int | None = Field(default=None, primary_key=True)
    partner_account_id: int = Field(foreign_key="account.id", index=True)
    end_customer: str
    end_customer_gstin: str | None = Field(default=None, index=True)
    city: str
    pincode: str | None = Field(default=None, index=True)
    solution_id: str | None = None
    categories: list[str] = Field(default_factory=list, sa_column=Column(JSON))
    est_value: float
    expected_close: date
    description: str
    status: str = Field(default="pending_review", index=True)  # pending_review | conflict | approved | rejected | withdrawn
    protected_until: date | None = None  # deal protection end; None = not protected
    reviewed_by: str | None = None
    reviewed_at: NaiveDatetime | None = None
    decision_note: str | None = None
    opportunity_id: int | None = Field(default=None, foreign_key="opportunity.id")


class RegistrationConflict(Provenance, table=True):
    __tablename__ = "registration_conflict"
    __table_args__ = (UniqueConstraint("registration_id", "other_registration_id", name="uq_registration_conflict_pair"),)

    id: int | None = Field(default=None, primary_key=True)
    registration_id: int = Field(foreign_key="project_registration.id", index=True)  # the newer registration
    other_registration_id: int = Field(foreign_key="project_registration.id", index=True)
    similarity: float
    reasons: list[dict[str, Any]] = Field(default_factory=list, sa_column=Column(JSON))
    status: str = Field(default="open", index=True)  # open | resolved
    resolution: str | None = None  # award_new | award_existing | allow_both | reject_both
    decided_by: str | None = None
    decided_at: NaiveDatetime | None = None
    note: str | None = None
