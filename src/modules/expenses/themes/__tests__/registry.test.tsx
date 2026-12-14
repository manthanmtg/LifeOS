import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { THEMES, THEME_LABELS } from "../registry";
import type { ThemeDashboardProps } from "../registry";
import type { ExpenseSettings } from "../../components/types";
import type { PeriodStats } from "../../lib/stats";

const settings: ExpenseSettings = {
  categories: [
    { name: "Food", subcategories: [] },
    { name: "Other", subcategories: [] },
  ],
  defaultCurrency: "USD",
  defaultAccount: "UPI",
  monthlyBudget: 1000,
  categoryBudgets: {},
  numberFormat: "western",
  theme: "calm",
  monthStartDay: 1,
  timezone: "",
  trackIncome: true,
  trackBudgets: true,
};

const baseViewModel: ThemeDashboardProps = {
  loading: false,
  period: { year: 2026, month: 10 },
  onPeriodChange: vi.fn(),
  settings,
  stats: {
    income: 4200,
    expense: 1200,
    net: 3000,
    expenseTrend: 0,
    netTrend: 0,
    budgetUsage: 0,
    burnRate: null,
  } as PeriodStats,
  wallets: [],
  budgets: [],
  entries: [
    {
      _id: "e1",
      payload: {
        amount: 12.5,
        currency: "USD",
        description: "Coffee beans",
        category: "Food",
        date: "2026-11-20T10:00:00.000Z",
        type: "expense",
        is_recurring: false,
      },
      created_at: "2026-11-20T10:00:00.000Z",
    },
  ],
  recurring: [],
  sweep: { running: false, error: null, result: null },
  onQuickAdd: vi.fn(),
  onEdit: vi.fn(),
  onDelete: vi.fn(),
  onRefresh: vi.fn(),
};

describe("expense theme registry", () => {
  it("exposes all three themes with a dashboard component", () => {
    expect(Object.keys(THEMES).sort()).toEqual(["calm", "ledger", "ops"]);
    for (const id of Object.keys(THEMES) as (keyof typeof THEMES)[]) {
      expect(THEMES[id].label).toBe(THEME_LABELS[id].label);
      expect(typeof THEMES[id].Dashboard).toBe("function");
    }
  });

  it.each([
    ["calm", /No entries in this period/i],
    ["ledger", /No entries for this period/i],
    ["ops", /No transactions this period/i],
  ] as const)("renders the empty state for %s", (id, emptyPattern) => {
    const Dashboard = THEMES[id].Dashboard;
    render(<Dashboard {...baseViewModel} entries={[]} />);
    expect(screen.getByText(emptyPattern)).toBeInTheDocument();
  });

  it.each([
    ["calm", /Loading recent activity/i],
    ["ledger", /Loading entries/i],
    ["ops", /Loading transactions/i],
  ] as const)(
    "renders a loading skeleton instead of a bare spinner for %s",
    (id, statusPattern) => {
      const Dashboard = THEMES[id].Dashboard;
      render(<Dashboard {...baseViewModel} loading entries={[]} />);
      const status = screen.getByRole("status", { name: statusPattern });
      expect(status).toBeInTheDocument();
      expect(status.querySelector("svg")).toBeNull();
    },
  );

  it.each(["calm", "ledger", "ops"] as const)(
    "renders an entry and month picker refresh button in the %s dashboard",
    (id) => {
      const onRefresh = vi.fn();
      const Dashboard = THEMES[id].Dashboard;
      render(<Dashboard {...baseViewModel} onRefresh={onRefresh} />);
      expect(screen.getByText("Coffee beans")).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Previous month" }),
      ).toBeInTheDocument();
      const refreshBtn = screen.getByRole("button", {
        name: "Refresh expenses",
      });
      expect(refreshBtn).toBeInTheDocument();
      fireEvent.click(refreshBtn);
      expect(onRefresh).toHaveBeenCalledTimes(1);
    },
  );
});
