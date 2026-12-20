import { expect, it } from "vitest";
import { billingRange, period, preset } from "./period";
import { spending } from "./spending";

const range = period(preset("This month", "2026-04-20"), true);
const row = (
  date: string,
  amount: number,
  currency = "INR",
  type = "expense",
) => ({ payload: { date, amount, currency, type, category: "Food" } });
it("compares local calendar windows, excludes income and keeps currencies separate", () => {
  const result = spending(
    [
      row("2026-03-31T20:00:00Z", 75),
      row("2026-04-01", 500, "INR", "income"),
      row("2026-04-02", 25, "USD"),
      row("2026-03-20", 50),
      row("2026-03-21", 60),
      row("2026-04-21", 200),
    ],
    range,
    "Asia/Kolkata",
    "INR",
  );
  expect(result.totalThisMonth).toBe(75);
  expect(result.trend).toBe(50);
  expect(result.currencies[0].series).toEqual(Array(20).fill(75));
  expect(result.currencies[1].trend).toBeNull();
  expect(result.currencies[1].total).toBe(25);
});
it("does not compare unequal months or a missing baseline", () => {
  const march = period(preset("Last month", "2024-04-01"), true);
  expect(march.previous.to).toBe("2024-02-29");
  expect(
    spending([row("2024-02-01", 10)], march, "UTC", "USD").trend,
  ).toBeNull();
  expect(spending([], range, "UTC", "USD").currencies).toEqual([]);
  expect(preset("Last week", "2026-01-01")).toEqual({
    from: "2025-12-22",
    to: "2025-12-28",
  });
});

it("honors a non-calendar expense month across years", () => {
  const range = billingRange("2026-01-04", 10);
  expect(range).toEqual({ from: "2025-12-10", to: "2026-01-04" });
  expect(period(range, true).previous).toEqual({
    from: "2025-11-10",
    to: "2025-12-05",
  });
  expect(billingRange("2026-01-04", 10, true).to).toBe("2025-12-09");
  expect(period({ from: "2026-04-01", to: "2026-04-01" }).previous.from).toBe(
    "2026-03-31",
  );
});
