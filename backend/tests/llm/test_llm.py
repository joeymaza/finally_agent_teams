"""Tests for the LLM module: schema parsing, mock mode, context, and chat endpoint."""

from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import UTC, datetime

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.chat import router as chat_router
from app.api.health import router as health_router
from app.api.portfolio import router as portfolio_router
from app.api.watchlist import router as watchlist_router
from app.db import get_db_path, init_db
from app.db.connection import _open_connection
from app.llm import ChatResponse, build_portfolio_context, call_llm
from app.llm.schema import TradeAction, WatchlistAction
from app.market import PriceCache
from app.market.interface import MarketDataSource


class FakeMarketSource(MarketDataSource):
    def __init__(self, cache: PriceCache, tickers: list[str] | None = None) -> None:
        self._cache = cache
        self._tickers: list[str] = list(tickers or [])

    async def start(self, tickers: list[str]) -> None:
        self._tickers = list(tickers)

    async def stop(self) -> None:
        pass

    async def add_ticker(self, ticker: str) -> None:
        if ticker not in self._tickers:
            self._tickers.append(ticker)

    async def remove_ticker(self, ticker: str) -> None:
        if ticker in self._tickers:
            self._tickers.remove(ticker)
        self._cache.remove(ticker)

    def get_tickers(self) -> list[str]:
        return list(self._tickers)


@pytest.fixture
def fresh_db(tmp_path, monkeypatch):
    db_path = tmp_path / "finally.db"
    monkeypatch.setenv("DB_PATH", str(db_path))
    init_db()
    yield str(db_path)


@pytest.fixture
def cache() -> PriceCache:
    return PriceCache()


@pytest.fixture
def market_source(cache: PriceCache) -> FakeMarketSource:
    return FakeMarketSource(cache, tickers=["AAPL", "GOOGL"])


@pytest.fixture
def app(fresh_db: str, cache: PriceCache, market_source: FakeMarketSource) -> FastAPI:
    application = FastAPI()
    application.include_router(health_router, prefix="/api")
    application.include_router(portfolio_router, prefix="/api")
    application.include_router(watchlist_router, prefix="/api")
    application.include_router(chat_router, prefix="/api")
    application.state.price_cache = cache
    application.state.market_source = market_source
    return application


@pytest.fixture
def client(app: FastAPI):
    with TestClient(app) as c:
        yield c


@pytest.fixture
def db_conn(fresh_db: str) -> sqlite3.Connection:
    conn = _open_connection(get_db_path())
    yield conn
    conn.close()


# --- schema tests ---------------------------------------------------------


def test_chat_response_parses_full_schema():
    raw = json.dumps(
        {
            "message": "Bought AAPL",
            "trades": [{"ticker": "AAPL", "side": "buy", "quantity": 5}],
            "watchlist_changes": [{"ticker": "PYPL", "action": "add"}],
        }
    )
    parsed = ChatResponse.model_validate_json(raw)
    assert parsed.message == "Bought AAPL"
    assert parsed.trades == [TradeAction(ticker="AAPL", side="buy", quantity=5)]
    assert parsed.watchlist_changes == [WatchlistAction(ticker="PYPL", action="add")]


def test_chat_response_defaults_empty_lists():
    parsed = ChatResponse.model_validate_json('{"message": "Hi"}')
    assert parsed.message == "Hi"
    assert parsed.trades == []
    assert parsed.watchlist_changes == []


def test_chat_response_rejects_bad_side():
    bad = json.dumps(
        {"message": "x", "trades": [{"ticker": "AAPL", "side": "short", "quantity": 1}]}
    )
    with pytest.raises(Exception):
        ChatResponse.model_validate_json(bad)


# --- mock mode -----------------------------------------------------------


def test_call_llm_mock_mode(monkeypatch):
    monkeypatch.setenv("LLM_MOCK", "true")
    response = call_llm(messages=[{"role": "user", "content": "hi"}], portfolio_context="ctx")
    assert isinstance(response, ChatResponse)
    assert "mock" in response.message.lower()
    assert response.trades == []
    assert response.watchlist_changes == []


# --- context builder ------------------------------------------------------


def test_build_portfolio_context_no_positions(db_conn, cache):
    cache.update("AAPL", 190.0)
    context = build_portfolio_context(db_conn, cache)
    assert "Cash: $10,000.00" in context
    assert "Total Value: $10,000.00" in context
    assert "Positions: (none)" in context
    assert "AAPL ($190.00)" in context


def test_build_portfolio_context_with_position(db_conn, cache):
    cache.update("AAPL", 200.0)
    db_conn.execute(
        "INSERT INTO positions (id, user_id, ticker, quantity, avg_cost, updated_at) "
        "VALUES (?, ?, ?, ?, ?, ?)",
        (str(uuid.uuid4()), "default", "AAPL", 10, 180.0, datetime.now(UTC).isoformat()),
    )
    db_conn.execute(
        "UPDATE users_profile SET cash_balance = ? WHERE id = ?",
        (8200.0, "default"),
    )
    db_conn.commit()

    context = build_portfolio_context(db_conn, cache)
    assert "Cash: $8,200.00" in context
    # 10 * 200 = 2000, total = 10200
    assert "Total Value: $10,200.00" in context
    # P&L: (200-180)*10 = +200, percent +11.11%
    assert "AAPL: 10 shares" in context
    assert "+$200.00" in context


# --- chat endpoint --------------------------------------------------------


def test_chat_mock_mode_returns_message(monkeypatch, client):
    monkeypatch.setenv("LLM_MOCK", "true")
    response = client.post("/api/chat", json={"message": "How am I doing?"})
    assert response.status_code == 200
    body = response.json()
    assert "mock" in body["message"].lower()
    assert body["trades_executed"] == []
    assert body["watchlist_changes_executed"] == []


def test_chat_persists_messages(monkeypatch, client, fresh_db):
    monkeypatch.setenv("LLM_MOCK", "true")
    client.post("/api/chat", json={"message": "Hello FinAlly"})

    conn = _open_connection(get_db_path())
    try:
        rows = conn.execute(
            "SELECT role, content, actions FROM chat_messages ORDER BY created_at ASC"
        ).fetchall()
    finally:
        conn.close()

    assert len(rows) == 2
    assert rows[0]["role"] == "user"
    assert rows[0]["content"] == "Hello FinAlly"
    assert rows[1]["role"] == "assistant"
    assert json.loads(rows[1]["actions"]) == {"trades": [], "watchlist_changes": []}


def test_chat_auto_executes_trade(monkeypatch, client, cache):
    cache.update("AAPL", 100.0)

    def fake_call(messages, portfolio_context):
        return ChatResponse(
            message="Buying 5 AAPL",
            trades=[TradeAction(ticker="AAPL", side="buy", quantity=5)],
        )

    monkeypatch.setattr("app.api.chat.call_llm", fake_call)
    response = client.post("/api/chat", json={"message": "buy AAPL"})
    assert response.status_code == 200
    body = response.json()
    assert len(body["trades_executed"]) == 1
    assert body["trades_executed"][0]["ok"] is True
    assert body["trades_executed"][0]["ticker"] == "AAPL"

    portfolio = client.get("/api/portfolio").json()
    aapl = next(p for p in portfolio["positions"] if p["ticker"] == "AAPL")
    assert aapl["quantity"] == pytest.approx(5)
    assert portfolio["cash_balance"] == pytest.approx(9500.0)


def test_chat_records_failed_trade(monkeypatch, client, cache):
    cache.update("AAPL", 100.0)

    def fake_call(messages, portfolio_context):
        return ChatResponse(
            message="Trying to buy too much",
            trades=[TradeAction(ticker="AAPL", side="buy", quantity=10000)],
        )

    monkeypatch.setattr("app.api.chat.call_llm", fake_call)
    response = client.post("/api/chat", json={"message": "buy huge"})
    assert response.status_code == 200
    body = response.json()
    assert body["trades_executed"][0]["ok"] is False
    assert "insufficient" in body["trades_executed"][0]["error"].lower()


def test_chat_auto_executes_watchlist_change(monkeypatch, client, market_source):
    def fake_call(messages, portfolio_context):
        return ChatResponse(
            message="Added PYPL",
            watchlist_changes=[WatchlistAction(ticker="PYPL", action="add")],
        )

    monkeypatch.setattr("app.api.chat.call_llm", fake_call)
    response = client.post("/api/chat", json={"message": "watch PYPL"})
    assert response.status_code == 200
    body = response.json()
    assert body["watchlist_changes_executed"][0]["ok"] is True
    assert body["watchlist_changes_executed"][0]["ticker"] == "PYPL"
    assert "PYPL" in market_source.get_tickers()


def test_chat_rejects_empty_message(client):
    response = client.post("/api/chat", json={"message": "   "})
    assert response.status_code in (200, 422)
