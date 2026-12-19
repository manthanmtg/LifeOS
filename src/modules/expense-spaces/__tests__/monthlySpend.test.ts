import { describe, expect, it } from "vitest";
import { monthlySpendSeries } from "../monthlySpend";

describe("monthly spend chart", () => {
  const november = { month: "2025-11", count: 1, amount: 400 };
  const february = { month: "2026-02", count: 2, amount: 125 };

  it("keeps each calendar month on the axis across the year boundary", () => {
    const rows = [november, february];
    expect(monthlySpendSeries(rows)).toEqual([
      november,
      { month: "2025-12", count: 0, amount: 0 },
      { month: "2026-01", count: 0, amount: 0 },
      february,
    ]);
    expect(rows).toEqual([november, february]);
  });

  it("adds no extra months to empty and single-month charts", () => {
    expect(monthlySpendSeries([])).toEqual([]);
    expect(monthlySpendSeries([november])).toEqual([november]);
  });
});
