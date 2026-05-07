"""Lazy database initialization: create schema and seed defaults."""

from __future__ import annotations

from app.db.connection import _open_connection, get_db_path
from app.db.schema import SCHEMA_SQL
from app.db.seed import seed_db


def init_db() -> None:
    """Create schema and seed defaults. Safe to call repeatedly."""
    path = get_db_path()
    if str(path) != ":memory:":
        path.parent.mkdir(parents=True, exist_ok=True)

    conn = _open_connection(path)
    try:
        conn.executescript(SCHEMA_SQL)
        seed_db(conn)
        conn.commit()
    finally:
        conn.close()
