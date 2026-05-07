import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { PositionsTable } from "../app/components/PositionsTable";
import { PortfolioHeatmap } from "../app/components/PortfolioHeatmap";
import { PnLChart } from "../app/components/PnLChart";
import { Watchlist } from "../app/components/Watchlist";
import type { Position, PortfolioSnapshot } from "../app/lib/types";

// Simulates the integration-tester repro: backend returned a non-array body
// (e.g. {detail: "Not Found"}). The frontend should not throw "n.map is not a function".
const notAnArray = { detail: "Not Found" } as unknown;

describe("non-array API response resilience", () => {
  it("PositionsTable renders empty state instead of crashing", () => {
    const { getByText } = render(
      <PositionsTable positions={notAnArray as Position[]} prices={{}} />,
    );
    expect(getByText(/No positions yet/i)).toBeInTheDocument();
  });

  it("PortfolioHeatmap renders empty state instead of crashing", () => {
    const { getByText } = render(
      <PortfolioHeatmap positions={notAnArray as Position[]} />,
    );
    expect(getByText(/No positions yet/i)).toBeInTheDocument();
  });

  it("PnLChart renders empty state instead of crashing", () => {
    const { getByText } = render(
      <PnLChart snapshots={notAnArray as PortfolioSnapshot[]} />,
    );
    expect(getByText(/No history yet/i)).toBeInTheDocument();
  });

  it("Watchlist renders empty state instead of crashing", () => {
    const { getByText } = render(
      <Watchlist
        tickers={notAnArray as string[]}
        prices={{}}
        history={{}}
        selected={null}
        onSelect={() => {}}
        onAdd={async () => {}}
        onRemove={async () => {}}
      />,
    );
    expect(getByText(/Watchlist empty/i)).toBeInTheDocument();
  });
});
