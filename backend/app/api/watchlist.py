"""Watchlist CRUD endpoints."""

from __future__ import annotations

import sqlite3
import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from app.db import get_db_path
from app.db.connection import _open_connection
from app.market import MarketDataSource, PriceCache

router = APIRouter(prefix="/watchlist", tags=["watchlist"])

DEFAULT_USER_ID = "default"


class AddTickerRequest(BaseModel):
    ticker: str = Field(..., min_length=1, max_length=16)


def _normalize_ticker(ticker: str) -> str:
    return ticker.strip().upper()


def _open_db() -> sqlite3.Connection:
    return _open_connection(get_db_path())


def _serialize_entry(row: sqlite3.Row, cache: PriceCache) -> dict:
    ticker = row["ticker"]
    update = cache.get(ticker)
    if update is not None:
        return {
            "ticker": ticker,
            "added_at": row["added_at"],
            "price": update.price,
            "previous_price": update.previous_price,
            "change": update.change,
            "change_percent": update.change_percent,
            "direction": update.direction,
        }
    return {
        "ticker": ticker,
        "added_at": row["added_at"],
        "price": None,
        "previous_price": None,
        "change": None,
        "change_percent": None,
        "direction": "flat",
    }


def _fetch_all(cache: PriceCache) -> list[dict]:
    conn = _open_db()
    try:
        rows = conn.execute(
            "SELECT ticker, added_at FROM watchlist WHERE user_id = ? ORDER BY added_at ASC",
            (DEFAULT_USER_ID,),
        ).fetchall()
    finally:
        conn.close()
    return [_serialize_entry(row, cache) for row in rows]


@router.get("")
def list_watchlist(request: Request) -> dict:
    """Return all watchlist entries with current price data."""
    cache: PriceCache = request.app.state.price_cache
    return {"watchlist": _fetch_all(cache)}


@router.post("")
async def add_watchlist(request: Request, payload: AddTickerRequest) -> dict:
    """Add a ticker to the watchlist (idempotent) and ensure data source tracks it."""
    ticker = _normalize_ticker(payload.ticker)
    if not ticker:
        raise HTTPException(status_code=422, detail="ticker must not be empty")

    cache: PriceCache = request.app.state.price_cache
    source: MarketDataSource = request.app.state.market_source

    conn = _open_db()
    try:
        conn.execute(
            "INSERT OR IGNORE INTO watchlist (id, user_id, ticker, added_at) VALUES (?, ?, ?, ?)",
            (str(uuid.uuid4()), DEFAULT_USER_ID, ticker, datetime.now(UTC).isoformat()),
        )
        conn.commit()
    finally:
        conn.close()

    if ticker not in source.get_tickers():
        await source.add_ticker(ticker)

    return {"watchlist": _fetch_all(cache)}


@router.delete("/{ticker}")
async def remove_watchlist(request: Request, ticker: str) -> dict:
    """Remove a ticker from the watchlist and stop tracking it."""
    normalized = _normalize_ticker(ticker)
    cache: PriceCache = request.app.state.price_cache
    source: MarketDataSource = request.app.state.market_source

    conn = _open_db()
    try:
        cur = conn.execute(
            "DELETE FROM watchlist WHERE user_id = ? AND ticker = ?",
            (DEFAULT_USER_ID, normalized),
        )
        conn.commit()
        deleted = cur.rowcount
    finally:
        conn.close()

    if deleted == 0:
        raise HTTPException(status_code=404, detail=f"ticker {normalized} not in watchlist")

    if normalized in source.get_tickers():
        await source.remove_ticker(normalized)

    return {"ok": True, "watchlist": _fetch_all(cache)}
