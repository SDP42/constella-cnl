"""RebateIQ tables: brand schemes with slabs, and partner claims.

Schemes run in calendar quarters. A claim is for one scheme, one partner and one closed quarter; the unique
constraint makes a second claim for the same quarter impossible (duplicate-claim detection at the database level).
"""

from datetime import date

from pydantic import NaiveDatetime
from sqlalchemy import UniqueConstraint
from sqlmodel import Field

from app.models_ext.platform import Provenance


class Scheme(Provenance, table=True):
    id: str = Field(primary_key=True)  # e.g. hon_q3
    brand: str = Field(index=True)
    name: str
    cadence: str = "quarterly"
    starts_on: date
    ends_on: date | None = None
    status: str = Field(default="active", index=True)  # active | retired


class SchemeSlab(Provenance, table=True):
    __tablename__ = "scheme_slab"
    __table_args__ = (UniqueConstraint("scheme_id", "threshold", name="uq_scheme_slab_threshold"),)

    id: int | None = Field(default=None, primary_key=True)
    scheme_id: str = Field(foreign_key="scheme.id", index=True)
    threshold: float  # quarterly brand turnover (INR) needed for this slab
    rate: float  # rebate as a share of the whole quarter's brand turnover


class RebateClaim(Provenance, table=True):
    __tablename__ = "rebate_claim"
    __table_args__ = (UniqueConstraint("scheme_id", "account_id", "period_start", name="uq_rebate_claim_period"),)

    id: int | None = Field(default=None, primary_key=True)
    scheme_id: str = Field(foreign_key="scheme.id", index=True)
    account_id: int = Field(foreign_key="account.id", index=True)
    period_start: date
    period_end: date
    amount_claimed: float
    turnover_validated: float  # recomputed from CNL's own transactions at submission
    rate_validated: float
    amount_validated: float
    validation: str  # matches | over_claim | under_claim | not_eligible
    status: str = Field(default="submitted", index=True)  # submitted | approved | rejected | paid
    submitted_by: str
    submitted_at: NaiveDatetime
    decided_by: str | None = None
    decided_at: NaiveDatetime | None = None
    approved_amount: float | None = None
    paid_at: NaiveDatetime | None = None
    note: str | None = None
