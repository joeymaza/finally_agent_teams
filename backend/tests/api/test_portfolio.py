"""Portfolio API tests covering trade execution and validation."""

from __future__ import annotations

import pytest


@pytest.fixture
def primed_cache(cache):
    cache.update("AAPL", 100.0)
    cache.update("GOOGL", 200.0)
    cache.update("MSFT", 50.0)
    return cache


def test_initial_portfolio_has_default_cash(client, primed_cache):
    response = client.get("/api/portfolio")
    assert response.status_code == 200
    body = response.json()
    assert body["cash_balance"] == pytest.approx(10000.0)
    assert body["positions"] == []
    assert body["total_value"] == pytest.approx(10000.0)


def test_buy_reduces_cash_and_creates_position(client, primed_cache):
    response = client.post(
        "/api/portfolio/trade",
        json={"ticker": "AAPL", "quantity": 10, "side": "buy"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["ok"] is True
    assert body["trade"]["price"] == pytest.approx(100.0)
    portfolio = body["portfolio"]
    assert portfolio["cash_balance"] == pytest.approx(9000.0)
    aapl = next(p for p in portfolio["positions"] if p["ticker"] == "AAPL")
    assert aapl["quantity"] == pytest.approx(10)
    assert aapl["avg_cost"] == pytest.approx(100.0)


def test_buy_insufficient_cash_returns_422(client, primed_cache):
    response = client.post(
        "/api/portfolio/trade",
        json={"ticker": "AAPL", "quantity": 1000, "side": "buy"},
    )
    assert response.status_code == 422


def test_sell_without_position_returns_422(client, primed_cache):
    response = client.post(
        "/api/portfolio/trade",
        json={"ticker": "AAPL", "quantity": 1, "side": "sell"},
    )
    assert response.status_code == 422


def test_sell_more_than_held_returns_422(client, primed_cache):
    client.post(
        "/api/portfolio/trade",
        json={"ticker": "AAPL", "quantity": 5, "side": "buy"},
    )
    response = client.post(
        "/api/portfolio/trade",
        json={"ticker": "AAPL", "quantity": 10, "side": "sell"},
    )
    assert response.status_code == 422


def test_sell_increases_cash_and_reduces_position(client, primed_cache):
    client.post(
        "/api/portfolio/trade",
        json={"ticker": "AAPL", "quantity": 10, "side": "buy"},
    )
    primed_cache.update("AAPL", 110.0)  # price moves up
    response = client.post(
        "/api/portfolio/trade",
        json={"ticker": "AAPL", "quantity": 4, "side": "sell"},
    )
    assert response.status_code == 200
    portfolio = response.json()["portfolio"]
    # 9000 cash after buy + 4 * 110 = 9440
    assert portfolio["cash_balance"] == pytest.approx(9440.0)
    aapl = next(p for p in portfolio["positions"] if p["ticker"] == "AAPL")
    assert aapl["quantity"] == pytest.approx(6)
    assert aapl["avg_cost"] == pytest.approx(100.0)


def test_sell_full_position_removes_it(client, primed_cache):
    client.post(
        "/api/portfolio/trade",
        json={"ticker": "AAPL", "quantity": 5, "side": "buy"},
    )
    response = client.post(
        "/api/portfolio/trade",
        json={"ticker": "AAPL", "quantity": 5, "side": "sell"},
    )
    portfolio = response.json()["portfolio"]
    assert all(p["ticker"] != "AAPL" for p in portfolio["positions"])
    assert portfolio["cash_balance"] == pytest.approx(10000.0)


def test_buy_weighted_avg_cost(client, primed_cache):
    client.post(
        "/api/portfolio/trade",
        json={"ticker": "AAPL", "quantity": 10, "side": "buy"},
    )
    primed_cache.update("AAPL", 120.0)
    response = client.post(
        "/api/portfolio/trade",
        json={"ticker": "AAPL", "quantity": 10, "side": "buy"},
    )
    assert response.status_code == 200
    aapl = next(
        p for p in response.json()["portfolio"]["positions"] if p["ticker"] == "AAPL"
    )
    # (10*100 + 10*120) / 20 = 110
    assert aapl["avg_cost"] == pytest.approx(110.0)
    assert aapl["quantity"] == pytest.approx(20)


def test_unrealized_pnl(client, primed_cache):
    client.post(
        "/api/portfolio/trade",
        json={"ticker": "AAPL", "quantity": 10, "side": "buy"},
    )
    primed_cache.update("AAPL", 110.0)
    response = client.get("/api/portfolio")
    aapl = next(p for p in response.json()["positions"] if p["ticker"] == "AAPL")
    assert aapl["unrealized_pnl"] == pytest.approx(100.0)
    assert aapl["pnl_percent"] == pytest.approx(10.0)


def test_history_includes_trade_snapshot(client, primed_cache):
    client.post(
        "/api/portfolio/trade",
        json={"ticker": "AAPL", "quantity": 1, "side": "buy"},
    )
    response = client.get("/api/portfolio/history")
    assert response.status_code == 200
    snapshots = response.json()["history"]
    assert len(snapshots) >= 1
    assert "total_value" in snapshots[0]
    assert "recorded_at" in snapshots[0]


def test_trade_quantity_must_be_positive(client, primed_cache):
    response = client.post(
        "/api/portfolio/trade",
        json={"ticker": "AAPL", "quantity": 0, "side": "buy"},
    )
    assert response.status_code == 422


def test_trade_invalid_side_rejected(client, primed_cache):
    response = client.post(
        "/api/portfolio/trade",
        json={"ticker": "AAPL", "quantity": 1, "side": "short"},
    )
    assert response.status_code == 422


def test_trade_without_cached_price_rejected(client, cache):
    # Cache has no prices at all
    response = client.post(
        "/api/portfolio/trade",
        json={"ticker": "AAPL", "quantity": 1, "side": "buy"},
    )
    assert response.status_code == 409
