"use client";

import { useEffect, useRef } from "react";
import {
  createChart,
  LineSeries,
  type IChartApi,
  type ISeriesApi,
  type LineData,
  type UTCTimestamp,
} from "lightweight-charts";
import type { PriceHistoryPoint, PriceTick } from "../lib/usePriceStream";
import { fmtMoney, fmtPct } from "../lib/format";

type MainChartProps = {
  ticker: string | null;
  history: PriceHistoryPoint[];
  tick?: PriceTick;
};

export function MainChart({ ticker, history, tick }: MainChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Line"> | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const chart = createChart(el, {
      layout: {
        background: { color: "#131a23" },
        textColor: "#8a96a3",
        fontFamily: "var(--font-geist-mono)",
      },
      grid: {
        vertLines: { color: "#1d242f" },
        horzLines: { color: "#1d242f" },
      },
      timeScale: {
        timeVisible: true,
        secondsVisible: true,
        borderColor: "#2a3340",
      },
      rightPriceScale: { borderColor: "#2a3340" },
      crosshair: {
        vertLine: { color: "#2a3340", labelBackgroundColor: "#209dd7" },
        horzLine: { color: "#2a3340", labelBackgroundColor: "#209dd7" },
      },
      autoSize: true,
    });
    const series = chart.addSeries(LineSeries, {
      color: "#209dd7",
      lineWidth: 2,
      priceLineVisible: true,
      priceLineColor: "#ecad0a",
    });
    chartRef.current = chart;
    seriesRef.current = series;

    return () => {
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
    };
  }, []);

  useEffect(() => {
    const series = seriesRef.current;
    if (!series) return;
    if (!history || history.length === 0) {
      series.setData([]);
      return;
    }
    // Lightweight Charts requires strictly increasing, unique timestamps.
    const seen = new Set<number>();
    const data: LineData[] = [];
    for (const p of history) {
      const t = Math.floor(p.time / 1000) as UTCTimestamp;
      if (seen.has(t)) continue;
      seen.add(t);
      data.push({ time: t, value: p.price });
    }
    data.sort((a, b) => (a.time as number) - (b.time as number));
    series.setData(data);
    chartRef.current?.timeScale().fitContent();
  }, [ticker, history]);

  const lastPrice = tick?.price ?? null;
  const firstPrice = history[0]?.price ?? null;
  const changePct =
    lastPrice !== null && firstPrice !== null && firstPrice !== 0
      ? ((lastPrice - firstPrice) / firstPrice) * 100
      : null;

  return (
    <section className="bg-[#131a23] border border-[#2a3340] rounded-lg flex flex-col h-full overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2 border-b border-[#2a3340]">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-widest text-[#8a96a3]">
            Chart
          </h2>
          <div className="flex items-baseline gap-3 mt-0.5">
            <span className="text-lg font-mono font-semibold">
              {ticker ?? "—"}
            </span>
            <span className="text-base font-mono">{fmtMoney(lastPrice)}</span>
            <span
              className={`text-xs font-mono ${
                (changePct ?? 0) >= 0 ? "text-[#16a34a]" : "text-[#ef4444]"
              }`}
            >
              {fmtPct(changePct)} since open
            </span>
          </div>
        </div>
      </div>
      <div ref={containerRef} className="flex-1 min-h-[260px]" />
    </section>
  );
}
