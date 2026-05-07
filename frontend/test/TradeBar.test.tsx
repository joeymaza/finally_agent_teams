import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TradeBar } from "../app/components/TradeBar";

const prices = {
  AAPL: { price: 200, previousPrice: 199, direction: "up" as const, timestamp: "" },
};

describe("TradeBar", () => {
  it("submits a buy order with the entered ticker and quantity", async () => {
    const onTrade = vi.fn().mockResolvedValue(undefined);
    render(<TradeBar selectedTicker={null} prices={prices} onTrade={onTrade} />);

    const tickerInput = screen.getByLabelText(/Trade ticker/i);
    const qtyInput = screen.getByLabelText(/Trade quantity/i);
    await userEvent.clear(tickerInput);
    await userEvent.type(tickerInput, "aapl");
    await userEvent.clear(qtyInput);
    await userEvent.type(qtyInput, "3");

    await userEvent.click(screen.getByTestId("buy-button"));

    await waitFor(() => {
      expect(onTrade).toHaveBeenCalledWith({
        ticker: "AAPL",
        quantity: 3,
        side: "buy",
      });
    });
  });

  it("surfaces backend errors inline", async () => {
    const onTrade = vi.fn().mockRejectedValue(new Error("Insufficient cash"));
    render(<TradeBar selectedTicker="AAPL" prices={prices} onTrade={onTrade} />);

    await userEvent.click(screen.getByTestId("buy-button"));

    expect(await screen.findByText(/Insufficient cash/)).toBeInTheDocument();
  });

  it("rejects non-positive quantities before calling onTrade", async () => {
    const onTrade = vi.fn();
    render(<TradeBar selectedTicker="AAPL" prices={prices} onTrade={onTrade} />);

    const qtyInput = screen.getByLabelText(/Trade quantity/i);
    await userEvent.clear(qtyInput);
    await userEvent.type(qtyInput, "0");
    await userEvent.click(screen.getByTestId("buy-button"));

    expect(onTrade).not.toHaveBeenCalled();
    expect(await screen.findByText(/Quantity must be > 0/)).toBeInTheDocument();
  });
});
