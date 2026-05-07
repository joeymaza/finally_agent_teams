import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { api } from "../app/lib/api";

function mockFetchOnce(body: unknown, ok = true) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok,
    json: async () => body,
    text: async () => JSON.stringify(body),
  });
  // @ts-expect-error — install a minimal mock on globalThis
  globalThis.fetch = fetchMock;
  return fetchMock;
}

describe("api response unwrapping", () => {
  const realFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it("getWatchlist unwraps a {watchlist: [...]} wrapper", async () => {
    mockFetchOnce({ watchlist: [{ ticker: "AAPL" }, { ticker: "GOOGL" }] });
    const result = await api.getWatchlist();
    expect(result).toEqual([{ ticker: "AAPL" }, { ticker: "GOOGL" }]);
  });

  it("getWatchlist accepts a bare array as well", async () => {
    mockFetchOnce([{ ticker: "TSLA" }]);
    const result = await api.getWatchlist();
    expect(result).toEqual([{ ticker: "TSLA" }]);
  });

  it("getWatchlist returns [] for unexpected shapes", async () => {
    mockFetchOnce({ detail: "Not Found" });
    const result = await api.getWatchlist();
    expect(result).toEqual([]);
  });

  it("getPortfolioHistory unwraps a {history: [...]} wrapper", async () => {
    mockFetchOnce({
      history: [
        { total_value: 10000, recorded_at: "2026-01-01T00:00:00Z" },
        { total_value: 10100, recorded_at: "2026-01-01T00:00:30Z" },
      ],
    });
    const result = await api.getPortfolioHistory();
    expect(result).toHaveLength(2);
    expect(result[0].total_value).toBe(10000);
  });

  it("getPortfolio coerces missing fields to defaults", async () => {
    mockFetchOnce({ cash_balance: 5000 });
    const portfolio = await api.getPortfolio();
    expect(portfolio.cash_balance).toBe(5000);
    expect(portfolio.positions).toEqual([]);
    expect(portfolio.total_value).toBe(0);
  });
});
