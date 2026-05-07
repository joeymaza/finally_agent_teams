import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Header } from "../app/components/Header";

describe("Header", () => {
  const baseProps = {
    totalValue: 12345.67,
    cashBalance: 5000,
    unrealizedPnl: 234.5,
    pnlPercent: 1.5,
    status: "connected" as const,
    chatOpen: false,
    onToggleChat: () => {},
  };

  it("renders portfolio value and cash balance", () => {
    render(<Header {...baseProps} />);
    expect(screen.getByText(/\$12,345\.67/)).toBeInTheDocument();
    expect(screen.getByText(/\$5,000\.00/)).toBeInTheDocument();
    expect(screen.getByText(/\+1\.50%/)).toBeInTheDocument();
  });

  it("toggles chat when the button is clicked", async () => {
    const onToggleChat = vi.fn();
    render(<Header {...baseProps} onToggleChat={onToggleChat} />);
    await userEvent.click(screen.getByRole("button", { name: /AI Chat/i }));
    expect(onToggleChat).toHaveBeenCalledTimes(1);
  });

  it("shows the live status when connected", () => {
    render(<Header {...baseProps} status="connected" />);
    expect(screen.getByText(/Live/i)).toBeInTheDocument();
  });

  it("shows the reconnecting status when reconnecting", () => {
    render(<Header {...baseProps} status="reconnecting" />);
    expect(screen.getByText(/Reconnecting/i)).toBeInTheDocument();
  });
});
