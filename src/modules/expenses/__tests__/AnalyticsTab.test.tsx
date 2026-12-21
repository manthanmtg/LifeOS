import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import AnalyticsTab from "../tabs/AnalyticsTab";
import type { ExpenseSettings } from "../components/types";

vi.mock("recharts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("recharts")>();
  return {
    ...actual,
    Legend: () => null,
  };
});

const baseSettings: ExpenseSettings = {
  categories: [{ name: "Food", subcategories: [] }],
  defaultCurrency: "USD",
  defaultAccount: "Credit Card",
  monthlyBudget: 0,
  categoryBudgets: {},
  numberFormat: "western",
  theme: "calm",
  monthStartDay: 1,
  timezone: "UTC",
  trackIncome: true,
  trackBudgets: true,
};

describe("AnalyticsTab loading state", () => {
  it("renders a contextual skeleton instead of plain loading text on initial fetch", () => {
    render(
      <AnalyticsTab expenses={[]} loading={true} settings={baseSettings} />,
    );

    const status = screen.getByRole("status", {
      name: "Loading spending analytics",
    });
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByText("Loading analytics…")).not.toBeInTheDocument();
  });

  it("renders the normal view once loading finishes", () => {
    render(
      <AnalyticsTab expenses={[]} loading={false} settings={baseSettings} />,
    );

    expect(
      screen.queryByRole("status", { name: "Loading spending analytics" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /Spending analytics/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("Cash Flow Trend")).toBeInTheDocument();
  });

  it("adapts the skeleton layout when trackIncome is false", () => {
    const { container } = render(
      <AnalyticsTab
        expenses={[]}
        loading={true}
        settings={{ ...baseSettings, trackIncome: false }}
      />,
    );

    expect(
      screen.getByRole("status", { name: "Loading spending analytics" }),
    ).toBeInTheDocument();
    expect(container.querySelector(".xl\\:grid-cols-4")).toBeNull();
  });
});
