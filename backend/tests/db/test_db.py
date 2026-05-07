"""Tests for the SQLite database layer."""

from __future__ import annotations

import sqlite3
from pathlib import Path

import pytest

from app.db import get_db_path, init_db
from app.db.connection import _open_connection
from app.db.schema import SCHEMA_SQL
from app.db.seed import DEFAULT_TICKERS, DEFAULT_USER_ID, seed_db

EXPECTED_TABLES = {
    "users_profile",
    "watchlist",
    "positions",
    "trades",
    "portfolio_snapshots",
    "chat_messages",
}


def _table_names(conn: sqlite3.Connection) -> set[str]:
    rows = conn.execute(
        "SELECT name FROM sqlite_master WHERE type='table'"
    ).fetchall()
    return {r[0] for r in rows}


def test_schema_creates_all_tables() -> None:
    conn = sqlite3.connect(":memory:")
    try:
        conn.executescript(SCHEMA_SQL)
        assert EXPECTED_TABLES.issubset(_table_names(conn))
    finally:
        conn.close()


def test_seed_inserts_default_user_and_watchlist() -> None:
    conn = sqlite3.connect(":memory:")
    try:
        conn.executescript(SCHEMA_SQL)
        seed_db(conn)
        conn.commit()

        users = conn.execute(
            "SELECT id, cash_balance FROM users_profile"
        ).fetchall()
        assert len(users) == 1
        assert users[0][0] == DEFAULT_USER_ID
        assert users[0][1] == 10000.0

        rows = conn.execute(
            "SELECT ticker FROM watchlist WHERE user_id = ?",
            (DEFAULT_USER_ID,),
        ).fetchall()
        tickers = {r[0] for r in rows}
        assert tickers == set(DEFAULT_TICKERS)
        assert len(rows) == 10
    finally:
        conn.close()


def test_seed_is_idempotent() -> None:
    conn = sqlite3.connect(":memory:")
    try:
        conn.executescript(SCHEMA_SQL)
        seed_db(conn)
        seed_db(conn)
        conn.commit()

        user_count = conn.execute(
            "SELECT COUNT(*) FROM users_profile"
        ).fetchone()[0]
        watch_count = conn.execute(
            "SELECT COUNT(*) FROM watchlist"
        ).fetchone()[0]
        assert user_count == 1
        assert watch_count == 10
    finally:
        conn.close()


def test_init_db_is_idempotent(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    db_file = tmp_path / "finally.db"
    monkeypatch.setenv("DB_PATH", str(db_file))

    init_db()
    init_db()  # second call must not error or duplicate

    assert db_file.exists()

    conn = _open_connection(db_file)
    try:
        assert EXPECTED_TABLES.issubset(_table_names(conn))
        user_count = conn.execute(
            "SELECT COUNT(*) FROM users_profile"
        ).fetchone()[0]
        watch_count = conn.execute(
            "SELECT COUNT(*) FROM watchlist"
        ).fetchone()[0]
        assert user_count == 1
        assert watch_count == 10
    finally:
        conn.close()


def test_get_db_path_uses_env_var(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    target = tmp_path / "custom.db"
    monkeypatch.setenv("DB_PATH", str(target))
    assert get_db_path() == target


def test_get_db_path_default(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("DB_PATH", raising=False)
    path = get_db_path()
    assert path.name == "finally.db"
    assert path.parent.name == "db"
