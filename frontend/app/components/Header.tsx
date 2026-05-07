"use client";

import type { ConnectionStatus } from "../lib/usePriceStream";
import { fmtMoney, fmtPct, pnlColor } from "../lib/format";

type HeaderProps = {
  totalValue: number | null;
  cashBalance: number | null;
  unrealizedPnl: number | null;
  pnlPercent: number | null;
  status: ConnectionStatus;
  onToggleChat: () => void;
  chatOpen: boolean;
};

const STATUS_COLORS: Record<ConnectionStatus, { color: string; label: string }> = {
  connected: { color: "#16a34a", label: "Live" },
  connecting: { color: "#ecad0a", label: "Connecting" },
  reconnecting: { color: "#ecad0a", label: "Reconnecting" },
  disconnected: { color: "#ef4444", label: "Disconnected" },
};

export function Header({
  totalValue,
  cashBalance,
  unrealizedPnl,
  pnlPercent,
  status,
  onToggleChat,
  chatOpen,
}: HeaderProps) {
  const statusInfo = STATUS_COLORS[status];

  return (
    <header className="border-b border-[#2a3340] bg-[#0d1117]/90 backdrop-blur sticky top-0 z-30">
      <div className="flex items-center justify-between px-6 py-3 gap-6">
        <div className="flex items-baseline gap-3">
          <span className="text-2xl font-bold tracking-tight text-[#ecad0a]">
            FinAlly
          </span>
          <span className="text-xs uppercase tracking-[0.25em] text-[#8a96a3]">
            AI Trading Workstation
          </span>
        </div>

        <div className="flex items-center gap-8 text-sm">
          <Stat
            label="Portfolio Value"
            value={fmtMoney(totalValue)}
            valueClass="text-[#d6dde6] text-base font-semibold"
          />
          <Stat
            label="Cash"
            value={fmtMoney(cashBalance)}
            valueClass="text-[#d6dde6] text-base font-semibold"
          />
          <Stat
            label="Unrealized P&L"
            value={
              <span className={pnlColor(unrealizedPnl)}>
                {fmtMoney(unrealizedPnl)}{" "}
                <span className="text-xs ml-1">{fmtPct(pnlPercent)}</span>
              </span>
            }
            valueClass="text-base font-semibold"
          />
        </div>

        <div className="flex items-center gap-4">
          <div
            className="flex items-center gap-2 text-xs text-[#8a96a3]"
            title={`SSE: ${statusInfo.label}`}
          >
            <span
              className={`inline-block w-2.5 h-2.5 rounded-full dot-pulse`}
              style={{ background: statusInfo.color, color: statusInfo.color }}
              data-testid="connection-dot"
            />
            <span>{statusInfo.label}</span>
          </div>

          <button
            onClick={onToggleChat}
            className="px-3 py-1.5 rounded-md text-sm font-medium transition-colors"
            style={{
              background: chatOpen ? "#753991" : "transparent",
              border: "1px solid #753991",
              color: chatOpen ? "#fff" : "#d6dde6",
            }}
          >
            {chatOpen ? "Hide Chat" : "AI Chat"}
          </button>
        </div>
      </div>
    </header>
  );
}

function Stat({
  label,
  value,
  valueClass,
}: {
  label: string;
  value: React.ReactNode;
  valueClass?: string;
}) {
  return (
    <div className="flex flex-col leading-tight">
      <span className="text-[10px] uppercase tracking-widest text-[#8a96a3]">
        {label}
      </span>
      <span className={valueClass}>{value}</span>
    </div>
  );
}
