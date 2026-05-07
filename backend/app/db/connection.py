"""SQLite connection management.

Resolves the database path from the DB_PATH env var or falls back to
``<project_root>/db/finally.db``. Connections enable WAL mode and use
``sqlite3.Row`` for dict-like row access.
"""

from __future__ import annotations

import os
import sqlite3
from collections.abc import Iterator
from pathlib import Path


def get_db_path() -> Path:
    """Return the resolved SQLite database path.

    Reads the ``DB_PATH`` environment variable first; otherwise resolves
    ``db/finally.db`` relative to the project root (two levels above
    ``backend/app/db/``).
    """
    env_path = os.environ.get("DB_PATH")
    if env_path:
        return Path(env_path)
    # connection.py -> app/db -> app -> backend -> project_root
    project_root = Path(__file__).resolve().parents[3]
    return project_root / "db" / "finally.db"


def _open_connection(path: str | Path) -> sqlite3.Connection:
    """Open a SQLite connection configured for the app."""
    conn = sqlite3.connect(str(path))
    conn.row_factory = sqlite3.Row
    # WAL mode improves concurrent read performance; harmless for :memory:.
    try:
        conn.execute("PRAGMA journal_mode=WAL;")
    except sqlite3.DatabaseError:
        pass
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


def get_db() -> Iterator[sqlite3.Connection]:
    """FastAPI dependency yielding a SQLite connection."""
    conn = _open_connection(get_db_path())
    try:
        yield conn
    finally:
        conn.close()
