"""Chat endpoint: LLM-driven trading assistant with auto-execution."""

from __future__ import annotations

import json
import logging
import sqlite3
import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from app.api.portfolio import perform_trade
from app.db import get_db_path
from app.db.connection import _open_connection
from app.llm import build_portfolio_context, call_llm
from app.market import MarketDataSource, PriceCache

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/chat", tags=["chat"])

DEFAULT_USER_ID = "default"
HISTORY_LIMIT = 20


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=4000)


def _open_db() -> sqlite3.Connection:
    return _open_connection(get_db_path())


def _now() -> str:
    return datetime.now(UTC).isoformat()


def _normalize_ticker(ticker: str) -> str:
    return ticker.strip().upper()


def _insert_message(
    conn: sqlite3.Connection,
    role: str,
    content: str,
    actions: dict | None = None,
) -> None:
    conn.execute(
        "INSERT INTO chat_messages (id, user_id, role, content, actions, created_at) "
        "VALUES (?, ?, ?, ?, ?, ?)",
        (
            str(uuid.uuid4()),
            DEFAULT_USER_ID,
            role,
            content,
            json.dumps(actions) if actions is not None else None,
            _now(),
        ),
    )


def _load_history(conn: sqlite3.Connection, limit: int = HISTORY_LIMIT) -> list[dict]:
    """Return the last `limit` chat_messages in chronological order as LLM messages."""
    rows = conn.execute(
        "SELECT role, content FROM chat_messages WHERE user_id = ? "
        "ORDER BY created_at DESC LIMIT ?",
        (DEFAULT_USER_ID, limit),
    ).fetchall()
    return [{"role": r["role"], "content": r["content"]} for r in reversed(rows)]


def _execute_watchlist_change(
    conn: sqlite3.Connection,
    source: MarketDataSource,
    ticker: str,
    action: str,
) -> dict:
    """Apply an LLM-requested watchlist change, returning a result record."""
    ticker = _normalize_ticker(ticker)
    if action == "add":
        conn.execute(
            "INSERT OR IGNORE INTO watchlist (id, user_id, ticker, added_at) VALUES (?, ?, ?, ?)",
            (str(uuid.uuid4()), DEFAULT_USER_ID, ticker, _now()),
        )
        return {"ticker": ticker, "action": "add", "ok": True}
    if action == "remove":
        cur = conn.execute(
            "DELETE FROM watchlist WHERE user_id = ? AND ticker = ?",
            (DEFAULT_USER_ID, ticker),
        )
        deleted = cur.rowcount > 0
        return {
            "ticker": ticker,
            "action": "remove",
            "ok": deleted,
            "error": None if deleted else "ticker not in watchlist",
        }
    return {"ticker": ticker, "action": action, "ok": False, "error": f"invalid action: {action}"}


async def _sync_market_source(
    source: MarketDataSource,
    watchlist_results: list[dict],
) -> None:
    """After successful watchlist DB writes, ensure the data source matches."""
    tracked = set(source.get_tickers())
    for entry in watchlist_results:
        if not entry.get("ok"):
            continue
        ticker = entry["ticker"]
        if entry["action"] == "add" and ticker not in tracked:
            await source.add_ticker(ticker)
            tracked.add(ticker)
        elif entry["action"] == "remove" and ticker in tracked:
            await source.remove_ticker(ticker)
            tracked.discard(ticker)


@router.post("")
async def chat(request: Request, payload: ChatRequest) -> dict:
    """Handle a chat turn: persist user message, call LLM, auto-execute, persist response."""
    cache: PriceCache = request.app.state.price_cache
    source: MarketDataSource = request.app.state.market_source

    user_text = payload.message.strip()
    if not user_text:
        raise HTTPException(status_code=422, detail="message must not be empty")

    conn = _open_db()
    try:
        _insert_message(conn, "user", user_text)
        history = _load_history(conn)
        portfolio_context = build_portfolio_context(conn, cache)
        conn.commit()
    finally:
        conn.close()

    llm_response = call_llm(history, portfolio_context)

    trades_executed: list[dict] = []
    watchlist_changes_executed: list[dict] = []

    conn = _open_db()
    try:
        for trade in llm_response.trades:
            try:
                result = perform_trade(
                    conn, cache, trade.ticker, trade.quantity, trade.side
                )
                trades_executed.append(
                    {
                        "ticker": result["trade"]["ticker"],
                        "side": result["trade"]["side"],
                        "quantity": result["trade"]["quantity"],
                        "price": result["trade"]["price"],
                        "ok": True,
                    }
                )
            except HTTPException as exc:
                trades_executed.append(
                    {
                        "ticker": trade.ticker,
                        "side": trade.side,
                        "quantity": trade.quantity,
                        "ok": False,
                        "error": str(exc.detail),
                    }
                )

        for change in llm_response.watchlist_changes:
            watchlist_changes_executed.append(
                _execute_watchlist_change(conn, source, change.ticker, change.action)
            )

        actions = {
            "trades": trades_executed,
            "watchlist_changes": watchlist_changes_executed,
        }
        _insert_message(conn, "assistant", llm_response.message, actions=actions)
        conn.commit()
    except Exception:
        conn.rollback()
        logger.exception("chat auto-execute failed")
        raise
    finally:
        conn.close()

    await _sync_market_source(source, watchlist_changes_executed)

    return {
        "message": llm_response.message,
        "trades_executed": trades_executed,
        "watchlist_changes_executed": watchlist_changes_executed,
    }
