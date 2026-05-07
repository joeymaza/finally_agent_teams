import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Watchlist } from "../app/components/Watchlist";

describe("Watchlist", () => {
  const tickers = ["AAPL", "GOOGL"];
  const prices = {
    AAPL: { price: 200, previousPrice: 198, direction: "up" as const, timestamp: "" },
  };
  const history = {
    AAPL: [
      { time: 1000, price: 198 },
      { time: 2000, price: 200 },
    ],
  };

  it("renders all tickers", () => {
    render(
      <Watchlist
        tickers={tickers}
        prices={prices}
        history={history}
        selected={null}
        onSelect={() => {}}
        onAdd={async () => {}}
        onRemove={async () => {}}
      />,
    );
    expect(screen.getByText("AAPL")).toBeInTheDocument();
    expect(screen.getByText("GOOGL")).toBeInTheDocument();
  });

  it("invokes onSelect when a row is clicked", async () => {
    const onSelect = vi.fn();
    render(
      <Watchlist
        tickers={tickers}
        prices={prices}
        history={history}
        selected={null}
        onSelect={onSelect}
        onAdd={async () => {}}
        onRemove={async () => {}}
      />,
    );
    await userEvent.click(screen.getByTestId("watchlist-row-AAPL"));
    expect(onSelect).toHaveBeenCalledWith("AAPL");
  });

  it("calls onAdd with an upper-cased ticker", async () => {
    const onAdd = vi.fn().mockResolvedValue(undefined);
    render(
      <Watchlist
        tickers={tickers}
        prices={prices}
        history={history}
        selected={null}
        onSelect={() => {}}
        onAdd={onAdd}
        onRemove={async () => {}}
      />,
    );
    const input = screen.getByLabelText(/Add ticker/i);
    await userEvent.type(input, "tsla");
    await userEvent.click(screen.getByRole("button", { name: /Add/i }));
    expect(onAdd).toHaveBeenCalledWith("TSLA");
  });

  it("renders an empty state when there are no tickers", () => {
    render(
      <Watchlist
        tickers={[]}
        prices={{}}
        history={{}}
        selected={null}
        onSelect={() => {}}
        onAdd={async () => {}}
        onRemove={async () => {}}
      />,
    );
    expect(screen.getByText(/Watchlist empty/i)).toBeInTheDocument();
  });
});
