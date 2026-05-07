"""Build a textual portfolio context block to feed into the LLM system prompt."""

from __future__ import annotations

import sqlite3

from app.market import PriceCache

DEFAULT_USER_ID = "default"


def _format_money(value: float) -> str:
    return f"${value:,.2f}"


def _format_signed(value: float) -> str:
    sign = "+" if value >= 0 else ""
    return f"{sign}${value:,.2f}"


def _format_signed_pct(value: float) -> str:
    sign = "+" if value >= 0 else ""
    return f"{sign}{value:.2f}%"


def build_portfolio_context(conn: sqlite3.Connection, cache: PriceCache) -> str:
    """Build a human-readable portfolio context string for the LLM prompt.

    Includes cash, positions with live P&L, watchlist with latest prices, and
    total portfolio value.
    """
    cash_row = conn.execute(
        "SELECT cash_balance FROM users_profile WHERE id = ?",
        (DEFAULT_USER_ID,),
    ).fetchone()
    cash = float(cash_row["cash_balance"]) if cash_row else 0.0

    position_rows = conn.execute(
        "SELECT ticker, quantity, avg_cost FROM positions WHERE user_id = ? ORDER BY ticker ASC",
        (DEFAULT_USER_ID,),
    ).fetchall()

    watch_rows = conn.execute(
        "SELECT ticker FROM watchlist WHERE user_id = ? ORDER BY ticker ASC",
        (DEFAULT_USER_ID,),
    ).fetchall()

    lines: list[str] = ["Portfolio Context:"]
    lines.append(f"Cash: {_format_money(cash)}")

    total_market_value = 0.0
    position_lines: list[str] = []
    for row in position_rows:
        ticker = row["ticker"]
        quantity = float(row["quantity"])
        avg_cost = float(row["avg_cost"])
        current = cache.get_price(ticker) or avg_cost
        market_value = current * quantity
        cost_basis = avg_cost * quantity
        pnl = market_value - cost_basis
        pnl_pct = (pnl / cost_basis * 100.0) if cost_basis > 0 else 0.0
        total_market_value += market_value
        position_lines.append(
            f"  {ticker}: {quantity:g} shares @ avg {_format_money(avg_cost)}, "
            f"current {_format_money(current)}, "
            f"P&L: {_format_signed(pnl)} ({_format_signed_pct(pnl_pct)})"
        )

    total_value = cash + total_market_value
    lines.append(f"Total Value: {_format_money(total_value)}")

    if position_lines:
        lines.append("Positions:")
        lines.extend(position_lines)
    else:
        lines.append("Positions: (none)")

    if watch_rows:
        watch_pieces: list[str] = []
        for row in watch_rows:
            ticker = row["ticker"]
            price = cache.get_price(ticker)
            price_str = _format_money(price) if price is not None else "n/a"
            watch_pieces.append(f"{ticker} ({price_str})")
        lines.append("Watchlist: " + ", ".join(watch_pieces))
    else:
        lines.append("Watchlist: (empty)")

    return "\n".join(lines)
