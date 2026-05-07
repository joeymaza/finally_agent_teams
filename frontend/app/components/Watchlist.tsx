"use client";

import { useEffect, useRef, useState } from "react";
import type { PriceHistoryPoint, PriceTick } from "../lib/usePriceStream";
import { Sparkline } from "./Sparkline";
import { fmtMoney, fmtPct } from "../lib/format";

type WatchlistProps = {
  tickers: string[];
  prices: Record<string, PriceTick>;
  history: Record<string, PriceHistoryPoint[]>;
  selected: string | null;
  onSelect: (ticker: string) => void;
  onAdd: (ticker: string) => Promise<void> | void;
  onRemove: (ticker: string) => Promise<void> | void;
};

export function Watchlist({
  tickers,
  prices,
  history,
  selected,
  onSelect,
  onAdd,
  onRemove,
}: WatchlistProps) {
  const [newTicker, setNewTicker] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = newTicker.trim().toUpperCase();
    if (!t) return;
    setSubmitting(true);
    setError(null);
    try {
      await onAdd(t);
      setNewTicker("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add ticker");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="bg-[#131a23] border border-[#2a3340] rounded-lg flex flex-col h-full overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 border-b border-[#2a3340]">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-[#8a96a3]">
          Watchlist
        </h2>
        <span className="text-[10px] text-[#8a96a3]">{tickers.length} tickers</span>
      </div>

      <form
        onSubmit={handleAdd}
        className="flex items-center gap-2 px-3 py-2 border-b border-[#2a3340]"
      >
        <input
          aria-label="Add ticker"
          value={newTicker}
          onChange={(e) => setNewTicker(e.target.value)}
          placeholder="Add ticker"
          className="flex-1 bg-[#0d1117] border border-[#2a3340] rounded px-2 py-1 text-xs uppercase placeholder:text-[#6c7785] focus:outline-none focus:border-[#209dd7]"
          maxLength={8}
        />
        <button
          type="submit"
          disabled={submitting || !newTicker.trim()}
          className="px-3 py-1 text-xs font-medium rounded border border-[#209dd7] text-[#209dd7] hover:bg-[#209dd7]/10 disabled:opacity-40"
        >
          Add
        </button>
      </form>
      {error && (
        <div className="px-3 py-1.5 text-xs text-[#ef4444] border-b border-[#2a3340]">
          {error}
        </div>
      )}

      <div className="flex-1 overflow-y-auto">
        <table className="w-full text-xs">
          <thead className="text-[10px] uppercase text-[#8a96a3]">
            <tr>
              <th className="text-left px-3 py-1.5">Ticker</th>
              <th className="text-right px-2 py-1.5">Price</th>
              <th className="text-right px-2 py-1.5">Chg %</th>
              <th className="text-right px-2 py-1.5">Trend</th>
              <th className="px-2 py-1.5"></th>
            </tr>
          </thead>
          <tbody>
            {(Array.isArray(tickers) ? tickers : []).map((ticker) => (
              <WatchlistRow
                key={ticker}
                ticker={ticker}
                tick={prices[ticker]}
                history={history[ticker] ?? []}
                isSelected={selected === ticker}
                onSelect={() => onSelect(ticker)}
                onRemove={() => onRemove(ticker)}
              />
            ))}
            {(!Array.isArray(tickers) || tickers.length === 0) && (
              <tr>
                <td colSpan={5} className="text-center py-6 text-[#8a96a3]">
                  Watchlist empty. Add a ticker above.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

type RowProps = {
  ticker: string;
  tick?: PriceTick;
  history: PriceHistoryPoint[];
  isSelected: boolean;
  onSelect: () => void;
  onRemove: () => void;
};

function WatchlistRow({ ticker, tick, history, isSelected, onSelect, onRemove }: RowProps) {
  const priceCellRef = useRef<HTMLTableCellElement | null>(null);
  const lastPriceRef = useRef<number | null>(null);
  const [confirmingRemove, setConfirmingRemove] = useState(false);

  useEffect(() => {
    if (!tick) return;
    const cell = priceCellRef.current;
    if (!cell) return;
    const last = lastPriceRef.current;
    if (last !== null && tick.price !== last) {
      const cls = tick.price > last ? "price-flash-up" : "price-flash-down";
      cell.classList.remove("price-flash-up", "price-flash-down");
      // force reflow to restart the animation
      void cell.offsetWidth;
      cell.classList.add(cls);
    }
    lastPriceRef.current = tick.price;
  }, [tick?.price, tick]);

  const firstPrice = history[0]?.price ?? tick?.price ?? null;
  const currentPrice = tick?.price ?? null;
  const changePct =
    firstPrice && currentPrice ? ((currentPrice - firstPrice) / firstPrice) * 100 : null;
  const positive = (changePct ?? 0) >= 0;

  return (
    <tr
      className={`border-t border-[#1d242f] cursor-pointer transition-colors ${
        isSelected ? "bg-[#209dd7]/10" : "hover:bg-[#1a2230]"
      }`}
      onClick={onSelect}
      data-testid={`watchlist-row-${ticker}`}
    >
      <td className="px-3 py-2 font-mono font-semibold text-[#d6dde6]">
        {ticker}
      </td>
      <td
        ref={priceCellRef}
        className="px-2 py-2 text-right font-mono"
        data-testid={`price-${ticker}`}
      >
        {currentPrice !== null ? fmtMoney(currentPrice) : "—"}
      </td>
      <td
        className={`px-2 py-2 text-right font-mono ${
          changePct === null
            ? "text-[#8a96a3]"
            : positive
              ? "text-[#16a34a]"
              : "text-[#ef4444]"
        }`}
      >
        {changePct === null ? "—" : fmtPct(changePct)}
      </td>
      <td className="px-2 py-2 text-right">
        <Sparkline points={history} positive={positive} />
      </td>
      <td className="px-2 py-2 text-right">
        {confirmingRemove ? (
          <button
            className="text-[10px] text-[#ef4444]"
            onClick={(e) => {
              e.stopPropagation();
              onRemove();
              setConfirmingRemove(false);
            }}
          >
            Confirm
          </button>
        ) : (
          <button
            className="text-[#6c7785] hover:text-[#ef4444] text-sm"
            onClick={(e) => {
              e.stopPropagation();
              setConfirmingRemove(true);
              setTimeout(() => setConfirmingRemove(false), 2500);
            }}
            aria-label={`Remove ${ticker}`}
            title={`Remove ${ticker}`}
          >
            ×
          </button>
        )}
      </td>
    </tr>
  );
}
