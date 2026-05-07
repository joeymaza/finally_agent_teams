import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { Sparkline } from "../app/components/Sparkline";

describe("Sparkline", () => {
  it("renders an empty placeholder when fewer than two points exist", () => {
    const { container } = render(<Sparkline points={[]} />);
    const line = container.querySelector("line");
    expect(line).not.toBeNull();
  });

  it("renders an SVG path when points are provided", () => {
    const points = [
      { time: 1000, price: 100 },
      { time: 2000, price: 102 },
      { time: 3000, price: 101 },
    ];
    const { container } = render(<Sparkline points={points} positive />);
    const paths = container.querySelectorAll("path");
    expect(paths.length).toBeGreaterThan(0);
  });
});
