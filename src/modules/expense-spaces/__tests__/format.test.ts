import { describe, expect, it } from "vitest";
import { expenseDate, formatExpenseMoney } from "../format";

describe("formatExpenseMoney", () => {
  it("formats western currency by default", () => {
    expect(formatExpenseMoney(1234567.89, "USD")).toBe("$1,234,567.89");
  });

  it("uses Indian digit grouping when requested", () => {
    expect(formatExpenseMoney(1234567.89, "INR", "indian")).toBe(
      "₹12,34,567.89",
    );
  });

  it("rounds to two fractional digits", () => {
    expect(formatExpenseMoney(12.345, "USD")).toBe("$12.35");
  });

  it("uses the currency's default fraction digits", () => {
    expect(formatExpenseMoney(1234, "JPY")).toBe("¥1,234");
  });

  it("formats negative and zero values", () => {
    expect(formatExpenseMoney(-12, "USD")).toBe("-$12.00");
    expect(formatExpenseMoney(0, "USD")).toBe("$0.00");
  });

  it("rejects invalid currency codes", () => {
    expect(() => formatExpenseMoney(1, "invalid")).toThrow(RangeError);
  });
});

describe("expenseDate", () => {
  it("formats an ISO date in UTC", () => {
    expect(expenseDate("2024-02-29")).toBe("29 Feb 2024");
  });

  it("preserves dates at year boundaries", () => {
    expect(expenseDate("2025-01-01")).toBe("1 Jan 2025");
  });

  it("reports invalid dates", () => {
    expect(expenseDate("not-a-date")).toBe("Invalid Date");
  });
});
