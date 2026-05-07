"use client";

import { Treemap, ResponsiveContainer, Tooltip } from "recharts";
import type { Position } from "../lib/types";
import { fmtMoney, fmtPct } from "../lib/format";

type HeatmapProps = {
  positions: Position[];
};

type CellData = {
  name: string;
  size: number;
  pnl: number;
  pnlPct: number;
  marketValue: number;
};

export function PortfolioHeatmap({ positions }: HeatmapProps) {
  const safe = Array.isArray(positions) ? positions : [];
  const data: CellData[] = safe
    .filter((p) => p.market_value > 0)
    .map((p) => ({
      name: p.ticker,
      size: p.market_value,
      pnl: p.unrealized_pnl,
      pnlPct: p.pnl_percent,
      marketValue: p.market_value,
    }));

  return (
    <section className="bg-[#131a23] border border-[#2a3340] rounded-lg flex flex-col h-full overflow-hidden">
      <div className="px-3 py-2 border-b border-[#2a3340]">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-[#8a96a3]">
          Portfolio Heatmap
        </h2>
      </div>
      <div className="flex-1 min-h-[200px] p-1">
        {data.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-[#8a96a3]">
            No positions yet — buy some shares to populate the heatmap.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <Treemap
              data={data}
              dataKey="size"
              stroke="#0d1117"
              animationDuration={300}
              content={<HeatmapCell />}
            >
              <Tooltip content={<HeatmapTooltip />} />
            </Treemap>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}

type CellProps = {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  name?: string;
  pnlPct?: number;
};

function HeatmapCell(props: CellProps) {
  const { x = 0, y = 0, width = 0, height = 0, name = "", pnlPct = 0 } = props;
  const fill = colorForPnl(pnlPct);
  if (width <= 0 || height <= 0) return null;

  const showLabel = width > 50 && height > 32;
  return (
    <g>
      <rect x={x} y={y} width={width} height={height} fill={fill} stroke="#0d1117" />
      {showLabel && (
        <>
          <text
            x={x + width / 2}
            y={y + height / 2 - 4}
            textAnchor="middle"
            fill="#fff"
            fontSize={Math.min(14, width / 4)}
            fontWeight={700}
            fontFamily="var(--font-geist-mono)"
          >
            {name}
          </text>
          <text
            x={x + width / 2}
            y={y + height / 2 + 12}
            textAnchor="middle"
            fill="#fff"
            fontSize={11}
            fontFamily="var(--font-geist-mono)"
            opacity={0.85}
          >
            {fmtPct(pnlPct)}
          </text>
        </>
      )}
    </g>
  );
}

function HeatmapTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload?: CellData }> }) {
  if (!active || !payload || payload.length === 0) return null;
  const data = payload[0]?.payload as CellData | undefined;
  if (!data) return null;
  return (
    <div className="bg-[#0d1117] border border-[#2a3340] px-3 py-2 rounded text-xs font-mono">
      <div className="font-semibold text-[#ecad0a]">{data.name}</div>
      <div>Value: {fmtMoney(data.marketValue)}</div>
      <div>P&L: {fmtMoney(data.pnl)} ({fmtPct(data.pnlPct)})</div>
    </div>
  );
}

function colorForPnl(pnlPct: number): string {
  // Map -10..+10% onto a red-to-green scale. Clamp values outside this range.
  const clamped = Math.max(-10, Math.min(10, pnlPct));
  if (clamped >= 0) {
    const intensity = clamped / 10; // 0..1
    const r = Math.round(34 + (22 - 34) * intensity);
    const g = Math.round(120 + (163 - 120) * intensity);
    const b = Math.round(60 + (74 - 60) * intensity);
    return `rgb(${r}, ${g}, ${b})`;
  }
  const intensity = -clamped / 10;
  const r = Math.round(120 + (239 - 120) * intensity);
  const g = Math.round(40 + (68 - 40) * intensity);
  const b = Math.round(40 + (68 - 40) * intensity);
  return `rgb(${r}, ${g}, ${b})`;
}
