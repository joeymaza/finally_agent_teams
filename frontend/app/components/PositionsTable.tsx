"use client";

import type { Position } from "../lib/types";
import type { PriceTick } from "../lib/usePriceStream";
import { fmtMoney, fmtNum, fmtPct, pnlColor } from "../lib/format";

type PositionsTableProps = {
  positions: Position[];
  prices: Record<string, PriceTick>;
};

export function PositionsTable({ positions, prices }: PositionsTableProps) {
  return (
    <section className="bg-[#131a23] border border-[#2a3340] rounded-lg flex flex-col h-full overflow-hidden">
      <div className="px-3 py-2 border-b border-[#2a3340]">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-[#8a96a3]">
          Positions
        </h2>
      </div>
      <div className="flex-1 overflow-y-auto">
        <table className="w-full text-xs">
          <thead className="text-[10px] uppercase text-[#8a96a3] sticky top-0 bg-[#131a23]">
            <tr>
              <th className="text-left px-3 py-1.5">Ticker</th>
              <th className="text-right px-2 py-1.5">Qty</th>
              <th className="text-right px-2 py-1.5">Avg Cost</th>
              <th className="text-right px-2 py-1.5">Last</th>
              <th className="text-right px-2 py-1.5">Mkt Value</th>
              <th className="text-right px-2 py-1.5">Unrealized P&L</th>
              <th className="text-right px-3 py-1.5">P&L %</th>
            </tr>
          </thead>
          <tbody>
            {!Array.isArray(positions) || positions.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center py-6 text-[#8a96a3]">
                  No positions yet.
                </td>
              </tr>
            ) : (
              positions.map((p) => {
                const live = prices[p.ticker]?.price ?? p.current_price;
                const liveValue = live * p.quantity;
                const livePnl = liveValue - p.avg_cost * p.quantity;
                const livePnlPct =
                  p.avg_cost > 0 ? (livePnl / (p.avg_cost * p.quantity)) * 100 : 0;
                return (
                  <tr key={p.ticker} className="border-t border-[#1d242f] hover:bg-[#1a2230]">
                    <td className="px-3 py-2 font-mono font-semibold">{p.ticker}</td>
                    <td className="px-2 py-2 text-right font-mono">{fmtNum(p.quantity, 4)}</td>
                    <td className="px-2 py-2 text-right font-mono">{fmtMoney(p.avg_cost)}</td>
                    <td className="px-2 py-2 text-right font-mono">{fmtMoney(live)}</td>
                    <td className="px-2 py-2 text-right font-mono">{fmtMoney(liveValue)}</td>
                    <td className={`px-2 py-2 text-right font-mono ${pnlColor(livePnl)}`}>
                      {fmtMoney(livePnl)}
                    </td>
                    <td className={`px-3 py-2 text-right font-mono ${pnlColor(livePnl)}`}>
                      {fmtPct(livePnlPct)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
