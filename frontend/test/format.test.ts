import { describe, it, expect } from "vitest";
import { fmtMoney, fmtNum, fmtPct, pnlColor } from "../app/lib/format";

describe("format helpers", () => {
  it("formats money values with two decimals", () => {
    expect(fmtMoney(1234.5)).toMatch(/\$1,234\.50/);
  });

  it("renders an em-dash when value is missing", () => {
    expect(fmtMoney(null)).toBe("—");
    expect(fmtMoney(undefined)).toBe("—");
    expect(fmtMoney(Number.NaN)).toBe("—");
  });

  it("formats numbers with the requested precision", () => {
    expect(fmtNum(3.14159, 3)).toMatch(/3\.142/);
  });

  it("formats percentages with sign", () => {
    expect(fmtPct(2.345)).toBe("+2.35%");
    expect(fmtPct(-1.2)).toBe("-1.20%");
    expect(fmtPct(0)).toBe("0.00%");
  });

  it("returns green/red classes for P&L sign", () => {
    expect(pnlColor(5)).toContain("16a34a");
    expect(pnlColor(-5)).toContain("ef4444");
    expect(pnlColor(0)).toContain("8a96a3");
  });
});
