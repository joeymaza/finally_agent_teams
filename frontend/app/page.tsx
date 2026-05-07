"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Header } from "./components/Header";
import { Watchlist } from "./components/Watchlist";
import { MainChart } from "./components/MainChart";
import { PortfolioHeatmap } from "./components/PortfolioHeatmap";
import { PnLChart } from "./components/PnLChart";
import { PositionsTable } from "./components/PositionsTable";
import { TradeBar } from "./components/TradeBar";
import { ChatPanel } from "./components/ChatPanel";
import { api } from "./lib/api";
import type { Portfolio, PortfolioSnapshot, TradeRequest, WatchlistEntry } from "./lib/types";
import { usePriceStream } from "./lib/usePriceStream";

export default function Page() {
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [history, setHistory] = useState<PortfolioSnapshot[]>([]);
  const [watchlist, setWatchlist] = useState<WatchlistEntry[]>([]);
  const [selectedTicker, setSelectedTicker] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(false);

  const stream = usePriceStream();

  const refreshPortfolio = useCallback(async () => {
    try {
      const p = await api.getPortfolio();
      setPortfolio(p);
    } catch {
      // intentionally ignore — surface only on user actions
    }
  }, []);

  const refreshHistory = useCallback(async () => {
    try {
      const h = await api.getPortfolioHistory();
      setHistory(h);
    } catch {
      // ignore
    }
  }, []);

  const refreshWatchlist = useCallback(async () => {
    try {
      const w = await api.getWatchlist();
      setWatchlist(w);
      setSelectedTicker((current) => {
        if (current && w.some((entry) => entry.ticker === current)) return current;
        return w[0]?.ticker ?? null;
      });
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void refreshPortfolio();
    void refreshHistory();
    void refreshWatchlist();
  }, [refreshPortfolio, refreshHistory, refreshWatchlist]);

  useEffect(() => {
    const portfolioTimer = setInterval(refreshPortfolio, 10_000);
    const historyTimer = setInterval(refreshHistory, 30_000);
    return () => {
      clearInterval(portfolioTimer);
      clearInterval(historyTimer);
    };
  }, [refreshPortfolio, refreshHistory]);

  const tickers = useMemo(
    () => (Array.isArray(watchlist) ? watchlist.map((w) => w.ticker) : []),
    [watchlist],
  );

  const positions = useMemo(
    () => (Array.isArray(portfolio?.positions) ? portfolio!.positions : []),
    [portfolio],
  );

  const livePortfolioValue = useMemo(() => {
    if (!portfolio) return null;
    let positionsValue = 0;
    for (const p of positions) {
      const live = stream.prices[p.ticker]?.price ?? p.current_price;
      positionsValue += live * p.quantity;
    }
    return portfolio.cash_balance + positionsValue;
  }, [portfolio, positions, stream.prices]);

  const liveUnrealizedPnl = useMemo(() => {
    if (!portfolio) return null;
    let pnl = 0;
    for (const p of positions) {
      const live = stream.prices[p.ticker]?.price ?? p.current_price;
      pnl += (live - p.avg_cost) * p.quantity;
    }
    return pnl;
  }, [portfolio, positions, stream.prices]);

  const livePnlPercent = useMemo(() => {
    if (!portfolio) return null;
    let costBasis = 0;
    for (const p of positions) {
      costBasis += p.avg_cost * p.quantity;
    }
    if (costBasis <= 0) return 0;
    return ((liveUnrealizedPnl ?? 0) / costBasis) * 100;
  }, [portfolio, positions, liveUnrealizedPnl]);

  const handleAddWatchlist = useCallback(
    async (ticker: string) => {
      await api.addWatchlist(ticker);
      await refreshWatchlist();
    },
    [refreshWatchlist],
  );

  const handleRemoveWatchlist = useCallback(
    async (ticker: string) => {
      await api.removeWatchlist(ticker);
      await refreshWatchlist();
    },
    [refreshWatchlist],
  );

  const handleTrade = useCallback(
    async (req: TradeRequest) => {
      const res = await api.trade(req);
      if (!res.success) {
        throw new Error(res.error ?? "Trade rejected");
      }
      await Promise.all([refreshPortfolio(), refreshHistory()]);
    },
    [refreshPortfolio, refreshHistory],
  );

  const handleChatReply = useCallback(() => {
    void refreshPortfolio();
    void refreshWatchlist();
    void refreshHistory();
  }, [refreshPortfolio, refreshWatchlist, refreshHistory]);

  return (
    <div className="flex flex-col min-h-screen">
      <Header
        totalValue={livePortfolioValue}
        cashBalance={portfolio?.cash_balance ?? null}
        unrealizedPnl={liveUnrealizedPnl}
        pnlPercent={livePnlPercent}
        status={stream.status}
        chatOpen={chatOpen}
        onToggleChat={() => setChatOpen((v) => !v)}
      />

      <div className="flex-1 flex min-h-0">
        <main
          className="flex-1 grid gap-3 p-3 min-h-0"
          style={{
            gridTemplateColumns: "minmax(280px, 320px) minmax(0, 1fr)",
            gridTemplateRows: "minmax(280px, 1.1fr) minmax(220px, 1fr) auto auto",
            gridTemplateAreas: `
              "watchlist chart"
              "watchlist analytics"
              "watchlist positions"
              "watchlist trade"
            `,
          }}
        >
          <div style={{ gridArea: "watchlist" }} className="min-h-0">
            <Watchlist
              tickers={tickers}
              prices={stream.prices}
              history={stream.history}
              selected={selectedTicker}
              onSelect={setSelectedTicker}
              onAdd={handleAddWatchlist}
              onRemove={handleRemoveWatchlist}
            />
          </div>

          <div style={{ gridArea: "chart" }} className="min-h-0 min-w-0">
            <MainChart
              ticker={selectedTicker}
              history={selectedTicker ? stream.history[selectedTicker] ?? [] : []}
              tick={selectedTicker ? stream.prices[selectedTicker] : undefined}
            />
          </div>

          <div
            style={{ gridArea: "analytics" }}
            className="grid gap-3 min-h-0 min-w-0"
          >
            <div
              className="grid gap-3 min-h-0 min-w-0"
              style={{ gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)" }}
            >
              <PortfolioHeatmap positions={positions} />
              <PnLChart snapshots={Array.isArray(history) ? history : []} />
            </div>
          </div>

          <div style={{ gridArea: "positions" }} className="min-h-0 min-w-0">
            <PositionsTable positions={positions} prices={stream.prices} />
          </div>

          <div style={{ gridArea: "trade" }}>
            <TradeBar
              selectedTicker={selectedTicker}
              prices={stream.prices}
              onTrade={handleTrade}
            />
          </div>
        </main>

        {chatOpen && (
          <div className="w-[360px] flex-shrink-0">
            <ChatPanel
              open={chatOpen}
              onClose={() => setChatOpen(false)}
              onAfterReply={handleChatReply}
            />
          </div>
        )}
      </div>
    </div>
  );
}
