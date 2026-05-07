"""FastAPI entrypoint for FinAlly backend."""

from __future__ import annotations

import asyncio
import logging
import uuid
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from app.api import health_router, portfolio_router, watchlist_router
from app.db import get_db_path, init_db
from app.db.connection import _open_connection
from app.market import PriceCache, create_market_data_source, create_stream_router

logger = logging.getLogger(__name__)

DEFAULT_USER_ID = "default"
SNAPSHOT_INTERVAL_SECONDS = 30.0


def _load_watchlist_tickers() -> list[str]:
    """Read tickers from the watchlist table to seed the market data source."""
    conn = _open_connection(get_db_path())
    try:
        rows = conn.execute(
            "SELECT ticker FROM watchlist WHERE user_id = ? ORDER BY added_at ASC",
            (DEFAULT_USER_ID,),
        ).fetchall()
    finally:
        conn.close()
    return [row["ticker"] for row in rows]


async def _snapshot_loop(app: FastAPI) -> None:
    """Background task: write a portfolio_snapshots row every SNAPSHOT_INTERVAL_SECONDS."""
    cache: PriceCache = app.state.price_cache
    while True:
        try:
            await asyncio.sleep(SNAPSHOT_INTERVAL_SECONDS)
            _write_snapshot(cache)
        except asyncio.CancelledError:
            break
        except Exception:
            logger.exception("portfolio snapshot task failed")


def _write_snapshot(cache: PriceCache) -> None:
    """Compute total portfolio value and append a snapshot row."""
    conn = _open_connection(get_db_path())
    try:
        cash_row = conn.execute(
            "SELECT cash_balance FROM users_profile WHERE id = ?",
            (DEFAULT_USER_ID,),
        ).fetchone()
        if cash_row is None:
            return
        cash = float(cash_row["cash_balance"])
        positions = conn.execute(
            "SELECT ticker, quantity, avg_cost FROM positions WHERE user_id = ?",
            (DEFAULT_USER_ID,),
        ).fetchall()
        total = cash
        for row in positions:
            price = cache.get_price(row["ticker"]) or float(row["avg_cost"])
            total += price * float(row["quantity"])
        conn.execute(
            "INSERT INTO portfolio_snapshots (id, user_id, total_value, recorded_at) "
            "VALUES (?, ?, ?, ?)",
            (
                str(uuid.uuid4()),
                DEFAULT_USER_ID,
                round(total, 4),
                datetime.now(UTC).isoformat(),
            ),
        )
        conn.commit()
    finally:
        conn.close()


@asynccontextmanager
async def lifespan(app: FastAPI):
    load_dotenv()

    init_db()

    cache: PriceCache = app.state.price_cache
    source = create_market_data_source(cache)
    tickers = _load_watchlist_tickers()
    await source.start(tickers)

    app.state.market_source = source

    snapshot_task = asyncio.create_task(_snapshot_loop(app), name="snapshot-loop")
    app.state.snapshot_task = snapshot_task

    logger.info("FinAlly backend started: %d tickers", len(tickers))

    try:
        yield
    finally:
        snapshot_task.cancel()
        try:
            await snapshot_task
        except asyncio.CancelledError:
            pass
        await source.stop()
        logger.info("FinAlly backend stopped")


def create_app() -> FastAPI:
    """Application factory used by uvicorn and tests.

    Router inclusion order matters: every API router (including the SSE stream
    router) must be registered BEFORE the StaticFiles catch-all mount, otherwise
    ``/api/stream/prices`` is shadowed by the static handler and returns 404.
    """
    app = FastAPI(title="FinAlly", version="0.1.0", lifespan=lifespan)

    # Create the price cache eagerly so the stream router can capture it before
    # the static mount is attached. The lifespan reuses this same cache instance.
    cache = PriceCache()
    app.state.price_cache = cache

    app.include_router(health_router, prefix="/api")
    app.include_router(portfolio_router, prefix="/api")
    app.include_router(watchlist_router, prefix="/api")
    app.include_router(create_stream_router(cache))

    # Optional chat router - only mount if available (built by llm-engineer)
    try:
        from app.api.chat import router as chat_router  # type: ignore[import-not-found]

        app.include_router(chat_router, prefix="/api")
    except ImportError:
        logger.info("chat router not yet available")

    static_dir = Path(__file__).parent.parent / "static"
    if static_dir.exists():
        app.mount("/", StaticFiles(directory=str(static_dir), html=True), name="static")

    return app


app = create_app()
