"""Pydantic models for LLM structured output."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class TradeAction(BaseModel):
    """A single trade the LLM wants to execute on the user's behalf."""

    ticker: str = Field(..., description="Ticker symbol, e.g. AAPL")
    side: Literal["buy", "sell"] = Field(..., description="buy or sell")
    quantity: float = Field(..., gt=0, description="Number of shares (fractional ok)")


class WatchlistAction(BaseModel):
    """A single watchlist modification."""

    ticker: str = Field(..., description="Ticker symbol")
    action: Literal["add", "remove"] = Field(..., description="add or remove")


class ChatResponse(BaseModel):
    """Structured response returned by the LLM."""

    message: str = Field(..., description="Conversational response shown to the user")
    trades: list[TradeAction] = Field(default_factory=list)
    watchlist_changes: list[WatchlistAction] = Field(default_factory=list)
