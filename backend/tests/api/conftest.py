"""Shared fixtures for API tests.

Each test gets a fresh SQLite file at ``tmp_path/finally.db`` and a FastAPI
``TestClient`` whose ``app.state.price_cache`` is preloaded with a fake
``MarketDataSource`` so we don't spin up the real GBM background task.
"""

from __future__ import annotations

from collections.abc import Iterator

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.health import router as health_router
from app.api.portfolio import router as portfolio_router
from app.api.watchlist import router as watchlist_router
from app.market import PriceCache
from app.market.interface import MarketDataSource


class FakeMarketSource(MarketDataSource):
    """Drop-in fake that records ticker membership without async work."""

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
def fresh_db(tmp_path, monkeypatch) -> Iterator[str]:
    """Configure DB_PATH to a temp file and run init_db so tables exist."""
    db_path = tmp_path / "finally.db"
    monkeypatch.setenv("DB_PATH", str(db_path))

    # Reload db modules so they re-resolve DB_PATH at call time.
    from app.db import init_db

    init_db()
    yield str(db_path)


@pytest.fixture
def cache() -> PriceCache:
    return PriceCache()


@pytest.fixture
def market_source(cache: PriceCache) -> FakeMarketSource:
    return FakeMarketSource(cache)


@pytest.fixture
def app(fresh_db: str, cache: PriceCache, market_source: FakeMarketSource) -> FastAPI:
    """Build a FastAPI app without lifespan (tests pre-populate state)."""
    application = FastAPI()
    application.include_router(health_router, prefix="/api")
    application.include_router(portfolio_router, prefix="/api")
    application.include_router(watchlist_router, prefix="/api")
    application.state.price_cache = cache
    application.state.market_source = market_source
    return application


@pytest.fixture
def client(app: FastAPI) -> Iterator[TestClient]:
    with TestClient(app) as c:
        yield c
