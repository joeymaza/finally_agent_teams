"""Watchlist API tests."""

from __future__ import annotations


def test_get_watchlist_returns_seeded_tickers(client, cache):
    cache.update("AAPL", 190.0)
    response = client.get("/api/watchlist")
    assert response.status_code == 200
    body = response.json()
    tickers = [entry["ticker"] for entry in body["watchlist"]]
    # 10 default seed tickers
    for expected in ("AAPL", "GOOGL", "MSFT", "AMZN", "TSLA"):
        assert expected in tickers


def test_get_watchlist_includes_price_when_cached(client, cache):
    cache.update("AAPL", 190.0)
    cache.update("AAPL", 191.5)  # second update creates a non-flat direction
    response = client.get("/api/watchlist")
    body = response.json()
    aapl = next(e for e in body["watchlist"] if e["ticker"] == "AAPL")
    assert aapl["price"] == 191.5
    assert aapl["direction"] == "up"


def test_get_watchlist_no_price_returns_nulls(client):
    response = client.get("/api/watchlist")
    body = response.json()
    aapl = next(e for e in body["watchlist"] if e["ticker"] == "AAPL")
    assert aapl["price"] is None
    assert aapl["direction"] == "flat"


def test_add_ticker_appears_in_watchlist(client, market_source):
    response = client.post("/api/watchlist", json={"ticker": "PYPL"})
    assert response.status_code == 200
    tickers = [e["ticker"] for e in response.json()["watchlist"]]
    assert "PYPL" in tickers
    assert "PYPL" in market_source.get_tickers()


def test_add_ticker_normalizes_to_upper(client, market_source):
    response = client.post("/api/watchlist", json={"ticker": "pypl"})
    assert response.status_code == 200
    tickers = [e["ticker"] for e in response.json()["watchlist"]]
    assert "PYPL" in tickers
    assert "PYPL" in market_source.get_tickers()


def test_add_ticker_idempotent(client, market_source):
    client.post("/api/watchlist", json={"ticker": "PYPL"})
    response = client.post("/api/watchlist", json={"ticker": "PYPL"})
    assert response.status_code == 200
    tickers = [e["ticker"] for e in response.json()["watchlist"]]
    assert tickers.count("PYPL") == 1


def test_remove_ticker(client, market_source):
    response = client.delete("/api/watchlist/AAPL")
    assert response.status_code == 200
    body = response.json()
    assert body["ok"] is True
    tickers = [e["ticker"] for e in body["watchlist"]]
    assert "AAPL" not in tickers


def test_remove_unknown_ticker_returns_404(client):
    response = client.delete("/api/watchlist/ZZZZ")
    assert response.status_code == 404


def test_add_ticker_rejects_blank(client):
    response = client.post("/api/watchlist", json={"ticker": ""})
    assert response.status_code == 422
