"""Which accounts a caller may see, as a set of ids (None = all). Same rule as ``can_see_account``:
head / architect / steward see all; a rep sees their region and the accounts they own; a partner sees only itself."""

from __future__ import annotations

from sqlmodel import Session, or_, select

from app.core.security import Principal
from app.models import Account


def visible_account_ids(s: Session, p: Principal) -> set[int] | None:
    if p.can("read:all"):
        return None
    if p.role == "partner":
        return {p.account_id} if p.account_id else set()
    if p.role == "rep":
        return set(s.exec(select(Account.id).where(or_(Account.region == p.region, Account.owner_rep_id == p.rep_id))).all())
    return set()


def check_account(s: Session, p: Principal, account_id: int) -> None:
    from fastapi import HTTPException

    ids = visible_account_ids(s, p)
    if ids is not None and account_id not in ids:
        raise HTTPException(403, "outside your scope")
