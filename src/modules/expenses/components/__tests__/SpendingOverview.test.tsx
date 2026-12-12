import { fireEvent, render, screen } from "@testing-library/react";
import { it, expect } from "vitest";
import { useExpenseStats } from "../../hooks/useExpenseStats";
import { DEFAULT_EXPENSE_SETTINGS } from "../../lib/settings-migration";
import type { Expense } from "../types";
import SpendingOverview from "../SpendingOverview";

const period = { year: 2026, month: 10 };
const settings = {
  ...DEFAULT_EXPENSE_SETTINGS,
  monthStartDay: 15,
  timezone: "Asia/Kolkata",
  defaultCurrency: "USD",
};
function entry(
  date: string,
  amount: number,
  currency = "USD",
  type: "income" | "expense" = "expense",
): Expense {
  return {
    _id: date,
    created_at: date,
    payload: {
      date,
      amount,
      currency,
      type,
      category: "Food",
      description: "Lunch",
      is_recurring: false,
    },
  };
}
function Overview({ entries }: { entries: Expense[] }) {
  const bundle = useExpenseStats(entries, settings, period);
  return (
    <SpendingOverview settings={settings} period={period} bundle={bundle} />
  );
}
it("shows cumulative local-day spending for the selected billing period and currency", () => {
  render(
    <Overview
      entries={[
        entry("2026-11-14T18:29:00Z", 500),
        entry("2026-11-14T18:30:00Z", 8),
        entry("2026-11-15T02:30:00Z", 2),
        entry("2026-11-16T08:00:00Z", 40, "EUR"),
        entry("2026-11-16T09:00:00Z", 70, "USD", "income"),
        entry("2026-11-17T08:30:00Z", 5),
      ]}
    />,
  );
  const chart = screen.getByRole("slider");
  expect(chart).toHaveAttribute("max", "2");
  expect(chart.getAttribute("aria-valuetext")).toContain("$15.00");
  fireEvent.change(chart, { target: { value: "1" } });
  expect(chart.getAttribute("aria-valuetext")).toContain("$10.00");
  expect(screen.getByText("3")).toBeInTheDocument();
  expect(screen.getByText(/All currencies in activity/)).toBeInTheDocument();
});
it("avoids plotting a trend without data", () => {
  render(<Overview entries={[]} />);
  expect(screen.queryByRole("slider")).toBeNull();
  expect(screen.getByText(/No spending recorded/)).toBeInTheDocument();
});
