"use client";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import type { PortfolioSnapshot } from "../lib/types";
import { fmtMoney } from "../lib/format";

type PnLChartProps = {
  snapshots: PortfolioSnapshot[];
};

export function PnLChart({ snapshots }: PnLChartProps) {
  const safe = Array.isArray(snapshots) ? snapshots : [];
  const data = safe.map((s) => ({
    t: new Date(s.recorded_at).getTime(),
    label: new Date(s.recorded_at).toLocaleTimeString(),
    value: s.total_value,
  }));
  const start = data[0]?.value ?? null;
  const end = data[data.length - 1]?.value ?? null;
  const positive = start !== null && end !== null ? end >= start : true;
  const stroke = positive ? "#16a34a" : "#ef4444";

  return (
    <section className="bg-[#131a23] border border-[#2a3340] rounded-lg flex flex-col h-full overflow-hidden">
      <div className="px-3 py-2 border-b border-[#2a3340]">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-[#8a96a3]">
          Portfolio Value Over Time
        </h2>
      </div>
      <div className="flex-1 min-h-[200px] p-2">
        {data.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-[#8a96a3]">
            No history yet — values are recorded every 30 seconds.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 16, bottom: 4, left: 4 }}>
              <CartesianGrid stroke="#1d242f" strokeDasharray="3 3" />
              <XAxis
                dataKey="label"
                stroke="#8a96a3"
                fontSize={10}
                tickLine={false}
                axisLine={{ stroke: "#2a3340" }}
                minTickGap={32}
              />
              <YAxis
                stroke="#8a96a3"
                fontSize={10}
                tickLine={false}
                axisLine={{ stroke: "#2a3340" }}
                tickFormatter={(v: number) => fmtMoney(v, 0)}
                domain={["auto", "auto"]}
                width={70}
              />
              <Tooltip content={<PnlTooltip />} />
              <Line
                type="monotone"
                dataKey="value"
                stroke={stroke}
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}

function PnlTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload?: { label: string; value: number } }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const p = payload[0]?.payload;
  if (!p) return null;
  return (
    <div className="bg-[#0d1117] border border-[#2a3340] px-3 py-2 rounded text-xs font-mono">
      <div className="text-[#8a96a3]">{p.label}</div>
      <div className="text-[#d6dde6]">{fmtMoney(p.value)}</div>
    </div>
  );
}
