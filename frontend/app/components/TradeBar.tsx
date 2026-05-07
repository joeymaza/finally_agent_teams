"use client";

import { useEffect, useState } from "react";
import type { TradeRequest } from "../lib/types";
import type { PriceTick } from "../lib/usePriceStream";
import { fmtMoney } from "../lib/format";

type TradeBarProps = {
  selectedTicker: string | null;
  prices: Record<string, PriceTick>;
  onTrade: (req: TradeRequest) => Promise<void>;
};

export function TradeBar({ selectedTicker, prices, onTrade }: TradeBarProps) {
  const [ticker, setTicker] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (selectedTicker && !submitting) {
      setTicker(selectedTicker);
    }
  }, [selectedTicker, submitting]);

  const liveTicker = ticker.trim().toUpperCase();
  const livePrice = liveTicker ? prices[liveTicker]?.price ?? null : null;
  const qtyNum = Number(quantity);
  const estCost = livePrice && qtyNum > 0 ? livePrice * qtyNum : null;

  const submit = async (side: "buy" | "sell") => {
    if (!liveTicker) {
      setFeedback({ kind: "error", text: "Enter a ticker." });
      return;
    }
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      setFeedback({ kind: "error", text: "Quantity must be > 0." });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      await onTrade({ ticker: liveTicker, quantity: qtyNum, side });
      setFeedback({
        kind: "success",
        text: `${side === "buy" ? "Bought" : "Sold"} ${qtyNum} ${liveTicker}`,
      });
    } catch (err) {
      setFeedback({
        kind: "error",
        text: err instanceof Error ? err.message : "Trade failed",
      });
    } finally {
      setSubmitting(false);
      setTimeout(() => setFeedback(null), 4000);
    }
  };

  return (
    <section className="bg-[#131a23] border border-[#2a3340] rounded-lg p-3 flex flex-wrap items-end gap-3">
      <div className="flex flex-col">
        <label className="text-[10px] uppercase tracking-widest text-[#8a96a3] mb-1">
          Ticker
        </label>
        <input
          aria-label="Trade ticker"
          value={ticker}
          onChange={(e) => setTicker(e.target.value)}
          className="bg-[#0d1117] border border-[#2a3340] rounded px-2 py-1.5 font-mono uppercase w-28 focus:outline-none focus:border-[#209dd7]"
          placeholder="AAPL"
          maxLength={8}
        />
      </div>
      <div className="flex flex-col">
        <label className="text-[10px] uppercase tracking-widest text-[#8a96a3] mb-1">
          Quantity
        </label>
        <input
          aria-label="Trade quantity"
          type="number"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          step="0.0001"
          min="0"
          className="bg-[#0d1117] border border-[#2a3340] rounded px-2 py-1.5 font-mono w-28 focus:outline-none focus:border-[#209dd7]"
        />
      </div>
      <div className="flex flex-col">
        <span className="text-[10px] uppercase tracking-widest text-[#8a96a3] mb-1">
          Live Price
        </span>
        <span className="font-mono text-sm h-[34px] flex items-center text-[#d6dde6]">
          {fmtMoney(livePrice)}
        </span>
      </div>
      <div className="flex flex-col">
        <span className="text-[10px] uppercase tracking-widest text-[#8a96a3] mb-1">
          Est. Total
        </span>
        <span className="font-mono text-sm h-[34px] flex items-center text-[#d6dde6]">
          {fmtMoney(estCost)}
        </span>
      </div>
      <div className="flex gap-2 ml-auto">
        <button
          onClick={() => submit("buy")}
          disabled={submitting}
          className="px-4 py-2 rounded font-medium text-sm transition-colors bg-[#209dd7] hover:bg-[#1b87b8] disabled:opacity-40 text-white"
          data-testid="buy-button"
        >
          {submitting ? "…" : "Buy"}
        </button>
        <button
          onClick={() => submit("sell")}
          disabled={submitting}
          className="px-4 py-2 rounded font-medium text-sm transition-colors bg-[#ef4444] hover:bg-[#c93636] disabled:opacity-40 text-white"
          data-testid="sell-button"
        >
          {submitting ? "…" : "Sell"}
        </button>
      </div>
      {feedback && (
        <div
          className={`w-full text-xs font-mono ${
            feedback.kind === "success" ? "text-[#16a34a]" : "text-[#ef4444]"
          }`}
          role="status"
        >
          {feedback.text}
        </div>
      )}
    </section>
  );
}
