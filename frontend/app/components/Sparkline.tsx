"use client";

import type { PriceHistoryPoint } from "../lib/usePriceStream";

type SparklineProps = {
  points: PriceHistoryPoint[];
  width?: number;
  height?: number;
  positive?: boolean;
};

export function Sparkline({
  points,
  width = 90,
  height = 28,
  positive = true,
}: SparklineProps) {
  if (!points || points.length < 2) {
    return (
      <svg width={width} height={height} aria-hidden>
        <line
          x1={0}
          x2={width}
          y1={height / 2}
          y2={height / 2}
          stroke="#2a3340"
          strokeDasharray="3 3"
        />
      </svg>
    );
  }

  const xs = points.map((p) => p.time);
  const ys = points.map((p) => p.price);
  const minX = xs[0];
  const maxX = xs[xs.length - 1];
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const dx = maxX - minX || 1;
  const dy = maxY - minY || 1;

  const stepX = (t: number) => ((t - minX) / dx) * (width - 2) + 1;
  const stepY = (v: number) => height - 2 - ((v - minY) / dy) * (height - 4);

  const d = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${stepX(p.time).toFixed(2)} ${stepY(p.price).toFixed(2)}`)
    .join(" ");

  const stroke = positive ? "#16a34a" : "#ef4444";
  const fillId = `sparkfill-${positive ? "up" : "down"}`;

  return (
    <svg width={width} height={height} aria-hidden>
      <defs>
        <linearGradient id={fillId} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.35" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path
        d={`${d} L ${(width - 1).toFixed(2)} ${(height - 1).toFixed(2)} L 1 ${(height - 1).toFixed(2)} Z`}
        fill={`url(#${fillId})`}
      />
      <path d={d} stroke={stroke} strokeWidth={1.4} fill="none" />
    </svg>
  );
}
