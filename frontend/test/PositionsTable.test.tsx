import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { PositionsTable } from "../app/components/PositionsTable";
import type { Position } from "../app/lib/types";

describe("PositionsTable", () => {
  it("renders an empty-state message when no positions exist", () => {
    render(<PositionsTable positions={[]} prices={{}} />);
    expect(screen.getByText(/No positions yet/i)).toBeInTheDocument();
  });

  it("renders position rows with live prices and P&L", () => {
    const positions: Position[] = [
      {
        ticker: "AAPL",
        quantity: 10,
        avg_cost: 180,
        current_price: 190,
        market_value: 1900,
        unrealized_pnl: 100,
        pnl_percent: 5.55,
      },
    ];
    const prices = {
      AAPL: { price: 200, previousPrice: 199, direction: "up" as const, timestamp: "" },
    };
    render(<PositionsTable positions={positions} prices={prices} />);
    expect(screen.getByText("AAPL")).toBeInTheDocument();
    // 10 * 200 = $2,000 market value, 10 * (200 - 180) = $200 P&L
    expect(screen.getByText(/\$2,000\.00/)).toBeInTheDocument();
    expect(screen.getByText(/\+11\.11%/)).toBeInTheDocument();
  });
});
