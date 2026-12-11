"""ServicePulse tables.

* ``ServiceTicket``  complaints and service calls against an installed asset. Starts empty: service history is never
                     invented, it is only recorded.
* ``InstalledAsset.warranty_end`` (added by migration 0004) holds a *recorded* warranty end date. When it is empty,
  ServicePulse shows an estimate from the standard warranty term rule and labels it as an estimate.
"""

from pydantic import NaiveDatetime
from sqlmodel import Field

from app.models_ext.platform import Provenance


class ServiceTicket(Provenance, table=True):
    __tablename__ = "service_ticket"

    id: int | None = Field(default=None, primary_key=True)
    asset_id: int = Field(foreign_key="installedasset.id", index=True)
    account_id: int = Field(foreign_key="account.id", index=True)
    category: str  # fault | installation | preventive | complaint
    severity: str = "medium"  # low | medium | high
    status: str = Field(default="open", index=True)  # open | in_progress | resolved
    summary: str
    resolution: str | None = None
    opened_at: NaiveDatetime = Field(index=True)
    closed_at: NaiveDatetime | None = None
