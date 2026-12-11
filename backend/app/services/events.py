"""Entity-level audit trail. Call ``record`` in the same session as the change, before commit, so the change and
its history are saved together or not at all."""

from __future__ import annotations

from typing import Any

from sqlmodel import Session, func, select

from app.models import EntityEvent
from app.state import state


def record(s: Session, entity: str, entity_id: Any, actor: str, role: str, action: str,
           before: dict[str, Any] | None = None, after: dict[str, Any] | None = None,
           note: str | None = None) -> EntityEvent:
    ev = EntityEvent(entity=entity, entity_id=str(entity_id), ts=state.now, actor=actor, role=role, action=action,
                     before=before, after=after, note=note)
    s.add(ev)
    return ev


def history(s: Session, entity: str | None, entity_id: str | None, limit: int, offset: int) -> dict[str, Any]:
    q = select(EntityEvent)
    n = select(func.count()).select_from(EntityEvent)
    if entity:
        q, n = q.where(EntityEvent.entity == entity), n.where(EntityEvent.entity == entity)
    if entity_id:
        q, n = q.where(EntityEvent.entity_id == entity_id), n.where(EntityEvent.entity_id == entity_id)
    rows = s.exec(q.order_by(EntityEvent.ts.desc(), EntityEvent.id.desc()).offset(offset).limit(limit)).all()
    return {"items": [r.model_dump() for r in rows], "total": s.exec(n).one(), "limit": limit, "offset": offset}
