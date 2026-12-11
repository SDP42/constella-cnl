"""Database engine + session helpers. SQLite for the prototype, Postgres-ready via URL.

The schema is owned by Alembic migrations (``backend/migrations``), not by ``create_all``:
  * a fresh or rebuilt database is brought to the latest revision with ``upgrade head``;
  * a database made before migrations existed (it has tables but no ``alembic_version``) is stamped at the
    baseline revision ``0001`` first, then upgraded, so its rows are kept.
"""

from collections.abc import Iterator

from sqlalchemy import inspect, text
from sqlmodel import Session, SQLModel, create_engine

from app.core.config import BASE_DIR, get_settings

settings = get_settings()
(BASE_DIR / "data").mkdir(exist_ok=True)

connect_args = {"check_same_thread": False} if settings.database_url.startswith("sqlite") else {}
engine = create_engine(settings.database_url, connect_args=connect_args)

BASELINE = "0001"


def _alembic(conn):
    from alembic.config import Config

    cfg = Config(str(BASE_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BASE_DIR / "migrations"))
    cfg.attributes["connection"] = conn
    cfg.attributes["configure_logger"] = False  # keep uvicorn's logging as it is
    return cfg


def init_db(drop: bool = False) -> None:
    from alembic import command

    from app import models  # noqa: F401  (register tables)

    if drop:
        SQLModel.metadata.drop_all(engine)
        with engine.begin() as conn:
            conn.execute(text("DROP TABLE IF EXISTS alembic_version"))
    with engine.begin() as conn:
        tables = set(inspect(conn).get_table_names())
        cfg = _alembic(conn)
        if tables and "alembic_version" not in tables:
            command.stamp(cfg, BASELINE)  # legacy database built by create_all before migrations existed
        command.upgrade(cfg, "head")


def get_session() -> Iterator[Session]:
    with Session(engine) as session:
        yield session
