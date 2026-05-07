"""Portfolio endpoints: GET state, POST trade, GET history."""

from __future__ import annotations

import logging
import sqlite3
import uuid
from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from app.db import get_db_path
from app.db.connection import _open_connection
from app.market import PriceCache

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/portfolio", tags=["portfolio"])

DEFAULT_USER_ID = "default"


class TradeRequest(BaseModel):
    ticker: str = Field(..., min_length=1, max_length=16)
    quantity: float = Field(..., gt=0)
    side: Literal["buy", "sell"]


def _open_db() -> sqlite3.Connection:
    return _open_connection(get_db_path())


def _normalize_ticker(ticker: str) -> str:
    return ticker.strip().upper()


def _resolve_price(ticker: str, cache: PriceCache, fallback: float | None = None) -> float:
    price = cache.get_price(ticker)
    if price is None:
        if fallback is None:
            raise HTTPException(
                status_code=409,
                detail=f"no price available for {ticker} yet",
            )
        return fallback
    return price


def _fetch_cash(conn: sqlite3.Connection) -> float:
    row = conn.execute(
        "SELECT cash_balance FROM users_profile WHERE id = ?",
        (DEFAULT_USER_ID,),
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=500, detail="user profile not initialized")
    return float(row["cash_balance"])


def _fetch_positions(conn: sqlite3.Connection) -> list[sqlite3.Row]:
    return conn.execute(
        "SELECT ticker, quantity, avg_cost FROM positions WHERE user_id = ? ORDER BY ticker ASC",
        (DEFAULT_USER_ID,),
    ).fetchall()


def _serialize_position(row: sqlite3.Row, cache: PriceCache) -> dict:
    ticker = row["ticker"]
    quantity = float(row["quantity"])
    avg_cost = float(row["avg_cost"])
    current_price = cache.get_price(ticker) or avg_cost
    market_value = current_price * quantity
    cost_basis = avg_cost * quantity
    unrealized_pnl = market_value - cost_basis
    pnl_percent = (unrealized_pnl / cost_basis * 100) if cost_basis > 0 else 0.0
    return {
        "ticker": ticker,
        "quantity": quantity,
        "avg_cost": round(avg_cost, 4),
        "current_price": round(current_price, 4),
        "market_value": round(market_value, 2),
        "unrealized_pnl": round(unrealized_pnl, 2),
        "pnl_percent": round(pnl_percent, 4),
    }


def _build_portfolio(conn: sqlite3.Connection, cache: PriceCache) -> dict:
    cash = _fetch_cash(conn)
    rows = _fetch_positions(conn)
    positions = [_serialize_position(r, cache) for r in rows]
    total_value = cash + sum(p["market_value"] for p in positions)
    return {
        "cash_balance": round(cash, 2),
        "total_value": round(total_value, 2),
        "positions": positions,
    }


def _record_snapshot(conn: sqlite3.Connection, total_value: float) -> None:
    conn.execute(
        "INSERT INTO portfolio_snapshots (id, user_id, total_value, recorded_at) VALUES (?, ?, ?, ?)",
        (str(uuid.uuid4()), DEFAULT_USER_ID, round(total_value, 4), datetime.now(UTC).isoformat()),
    )


@router.get("")
def get_portfolio(request: Request) -> dict:
    """Return cash balance, positions, and total value."""
    cache: PriceCache = request.app.state.price_cache
    conn = _open_db()
    try:
        return _build_portfolio(conn, cache)
    finally:
        conn.close()


def perform_trade(
    conn: sqlite3.Connection,
    cache: PriceCache,
    ticker: str,
    quantity: float,
    side: str,
) -> dict:
    """Run trade validation and DB writes against an open connection.

    Shared between the REST endpoint and the LLM-driven chat flow. Raises
    HTTPException on validation failures (422 / 409). Caller owns commit/rollback.
    """
    if quantity <= 0:
        raise HTTPException(status_code=422, detail="quantity must be > 0")
    if side not in ("buy", "sell"):
        raise HTTPException(status_code=422, detail=f"invalid side: {side}")

    ticker = _normalize_ticker(ticker)
    price = _resolve_price(ticker, cache)
    now = datetime.now(UTC).isoformat()

    cash = _fetch_cash(conn)
    existing = conn.execute(
        "SELECT id, quantity, avg_cost FROM positions WHERE user_id = ? AND ticker = ?",
        (DEFAULT_USER_ID, ticker),
    ).fetchone()

    if side == "buy":
        cost = price * quantity
        if cost > cash + 1e-9:
            raise HTTPException(
                status_code=422,
                detail=f"insufficient cash: need {cost:.2f}, have {cash:.2f}",
            )
        new_cash = cash - cost

        if existing is None:
            conn.execute(
                "INSERT INTO positions (id, user_id, ticker, quantity, avg_cost, updated_at) "
                "VALUES (?, ?, ?, ?, ?, ?)",
                (str(uuid.uuid4()), DEFAULT_USER_ID, ticker, quantity, price, now),
            )
        else:
            old_qty = float(existing["quantity"])
            old_avg = float(existing["avg_cost"])
            new_qty = old_qty + quantity
            new_avg = ((old_qty * old_avg) + (quantity * price)) / new_qty
            conn.execute(
                "UPDATE positions SET quantity = ?, avg_cost = ?, updated_at = ? WHERE id = ?",
                (new_qty, new_avg, now, existing["id"]),
            )
    else:
        if existing is None:
            raise HTTPException(
                status_code=422,
                detail=f"no position in {ticker} to sell",
            )
        old_qty = float(existing["quantity"])
        if quantity > old_qty + 1e-9:
            raise HTTPException(
                status_code=422,
                detail=f"insufficient shares: have {old_qty}, requested {quantity}",
            )
        proceeds = price * quantity
        new_cash = cash + proceeds
        new_qty = old_qty - quantity
        if new_qty < 1e-9:
            conn.execute("DELETE FROM positions WHERE id = ?", (existing["id"],))
        else:
            conn.execute(
                "UPDATE positions SET quantity = ?, updated_at = ? WHERE id = ?",
                (new_qty, now, existing["id"]),
            )

    conn.execute(
        "UPDATE users_profile SET cash_balance = ? WHERE id = ?",
        (new_cash, DEFAULT_USER_ID),
    )
    conn.execute(
        "INSERT INTO trades (id, user_id, ticker, side, quantity, price, executed_at) "
        "VALUES (?, ?, ?, ?, ?, ?, ?)",
        (str(uuid.uuid4()), DEFAULT_USER_ID, ticker, side, quantity, price, now),
    )

    portfolio = _build_portfolio(conn, cache)
    _record_snapshot(conn, portfolio["total_value"])
    return {
        "ok": True,
        "trade": {
            "ticker": ticker,
            "side": side,
            "quantity": quantity,
            "price": round(price, 4),
            "executed_at": now,
        },
        "portfolio": portfolio,
    }


@router.post("/trade")
def execute_trade(request: Request, payload: TradeRequest) -> dict:
    """Execute a market order at the current cached price.

    Buy: requires cash >= quantity * price; updates avg_cost as weighted average.
    Sell: requires existing quantity >= requested; FIFO simple — keeps avg_cost.
    Records a trade row and a portfolio snapshot.
    """
    cache: PriceCache = request.app.state.price_cache
    conn = _open_db()
    try:
        result = perform_trade(conn, cache, payload.ticker, payload.quantity, payload.side)
        conn.commit()
        return result
    except HTTPException:
        conn.rollback()
        raise
    except Exception:
        conn.rollback()
        logger.exception("trade execution failed")
        raise
    finally:
        conn.close()


@router.get("/history")
def get_history(request: Request) -> dict:
    """Return up to the last 500 portfolio snapshots, ordered by time ascending."""
    conn = _open_db()
    try:
        rows = conn.execute(
            "SELECT total_value, recorded_at FROM portfolio_snapshots "
            "WHERE user_id = ? ORDER BY recorded_at DESC LIMIT 500",
            (DEFAULT_USER_ID,),
        ).fetchall()
    finally:
        conn.close()

    snapshots = [
        {"total_value": float(r["total_value"]), "recorded_at": r["recorded_at"]}
        for r in reversed(rows)
    ]
    return {"history": snapshots}
