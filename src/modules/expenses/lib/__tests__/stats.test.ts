import { describe, expect, it } from "vitest";
import type { Expense, ExpenseSettings } from "../../components/types";
import {
  annualMonthlyBreakdown,
  availableYears,
  budgetProgress,
  categoryTotals,
  computePeriodStats,
  entriesInPeriod,
  previousPeriod,
  subcategoryTotals,
  toPeriod,
  walletTotals,
} from "../stats";

function entry(
  partial: Partial<Expense["payload"]> & { amount: number; date: string },
): Expense {
  return {
    _id: Math.random().toString(36).slice(2),
    payload: {
      currency: "USD",
      description: "Test entry",
      category: "Food",
      type: "expense",
      is_recurring: false,
      ...partial,
    } as Expense["payload"],
    created_at: partial.date,
  };
}

const settings: ExpenseSettings = {
  categories: [
    { name: "Food", subcategories: [] },
    { name: "Other", subcategories: [] },
  ],
  defaultCurrency: "USD",
  defaultAccount: "UPI",
  monthlyBudget: 1000,
  categoryBudgets: { Food: 400 },
  numberFormat: "western",
  theme: "calm",
  monthStartDay: 1,
  timezone: "",
  trackIncome: true,
  trackBudgets: true,
};

describe("toPeriod", () => {
  it("maps dates to calendar months with the default month start", () => {
    expect(toPeriod("2026-01-15T10:00:00.000Z")).toEqual({
      year: 2026,
      month: 0,
    });
    expect(toPeriod("2026-12-31T10:00:00.000Z")).toEqual({
      year: 2026,
      month: 11,
    });
  });

  it("keeps midnight UTC postings in their recorded month", () => {
    expect(toPeriod("2026-12-01T00:00:00.000Z")).toEqual({
      year: 2026,
      month: 11,
    });
  });

  it("rolls dates before the month start into the previous period", () => {
    expect(toPeriod("2026-01-05T10:00:00.000Z", 10)).toEqual({
      year: 2025,
      month: 11,
    });
  });

  it("falls back to epoch for invalid dates", () => {
    expect(toPeriod("not-a-date")).toEqual({ year: 1970, month: 0 });
  });

  it("reads instants in the configured timezone when given", () => {
    // 2026-06-30T20:00Z is already July 1 in India.
    expect(toPeriod("2026-06-30T20:00:00.000Z", 1, "Asia/Kolkata")).toEqual({
      year: 2026,
      month: 6,
    });
    // Same instant stays in June when read as UTC.
    expect(toPeriod("2026-06-30T20:00:00.000Z")).toEqual({
      year: 2026,
      month: 5,
    });
  });

  it("honors monthStartDay together with a timezone", () => {
    // July 1 IST; with monthStartDay=5 it belongs to the June period.
    expect(toPeriod("2026-06-30T20:00:00.000Z", 5, "Asia/Kolkata")).toEqual({
      year: 2026,
      month: 5,
    });
  });
});

describe("previousPeriod", () => {
  it("wraps across year boundaries", () => {
    expect(previousPeriod({ year: 2026, month: 0 })).toEqual({
      year: 2025,
      month: 11,
    });
    expect(previousPeriod({ year: 2026, month: 5 })).toEqual({
      year: 2026,
      month: 4,
    });
  });
});

describe("entriesInPeriod", () => {
  it("filters by period honoring month start day", () => {
    const expenses = [
      entry({ amount: 10, date: "2026-01-05T10:00:00.000Z" }),
      entry({ amount: 20, date: "2026-01-15T10:00:00.000Z" }),
    ];
    expect(entriesInPeriod(expenses, { year: 2026, month: 0 })).toHaveLength(2);
    expect(
      entriesInPeriod(expenses, { year: 2026, month: 0 }, 10),
    ).toHaveLength(1);
  });
});

describe("computePeriodStats", () => {
  it("totals income and expense and computes net", () => {
    const expenses = [
      entry({ amount: 300, date: "2026-11-02T10:00:00.000Z", type: "income" }),
      entry({ amount: 120, date: "2026-11-03T10:00:00.000Z" }),
      entry({ amount: 80, date: "2026-11-04T10:00:00.000Z" }),
    ];
    const stats = computePeriodStats(
      expenses,
      { year: 2026, month: 10 },
      settings,
      new Date(2026, 11, 5),
    );
    expect(stats.income).toBe(300);
    expect(stats.expense).toBe(200);
    expect(stats.net).toBe(100);
  });

  it("handles zero previous period without NaN", () => {
    const stats = computePeriodStats(
      [entry({ amount: 100, date: "2026-11-02T10:00:00.000Z" })],
      { year: 2026, month: 10 },
      settings,
      new Date(2026, 11, 5),
    );
    expect(stats.expenseTrend).toBe(0);
    expect(stats.netTrend).toBe(0);
  });

  it("computes burn rate for the current real month and full months otherwise", () => {
    const expenses = [entry({ amount: 100, date: "2026-11-02T10:00:00.000Z" })];
    const current = computePeriodStats(
      expenses,
      { year: 2026, month: 10 },
      settings,
      new Date("2026-11-11T00:00:00.000Z"),
    );
    expect(current.burnRate).toBeCloseTo(10); // 100 over 10 elapsed days

    const past = computePeriodStats(
      expenses,
      { year: 2026, month: 10 },
      settings,
      new Date("2026-12-15T00:00:00.000Z"),
    );
    expect(past.burnRate).toBeCloseTo(100 / 30);
  });

  it("reports budget usage as 0 when no budget configured", () => {
    const stats = computePeriodStats(
      [entry({ amount: 100, date: "2026-11-02T10:00:00.000Z" })],
      { year: 2026, month: 10 },
      { ...settings, monthlyBudget: 0 },
      new Date(2026, 11, 5),
    );
    expect(stats.budgetUsage).toBe(0);
  });
});

describe("walletTotals", () => {
  it("rolls up by account with income and expense", () => {
    const totals = walletTotals([
      entry({
        amount: 100,
        date: "2026-11-01T10:00:00.000Z",
        account: "UPI",
        type: "income",
      }),
      entry({ amount: 40, date: "2026-11-02T10:00:00.000Z", account: "UPI" }),
      entry({
        amount: 10,
        date: "2026-11-03T10:00:00.000Z",
        account: "Credit Card",
      }),
    ]);
    const upi = totals.find((w) => w.name === "UPI");
    expect(upi).toMatchObject({ income: 100, expense: 40, total: 60 });
  });
});

describe("categoryTotals / subcategoryTotals", () => {
  it("splits income and expense categories sorted desc", () => {
    const totals = categoryTotals([
      entry({ amount: 50, date: "2026-11-01T10:00:00.000Z", category: "Food" }),
      entry({ amount: 30, date: "2026-11-02T10:00:00.000Z", category: "Food" }),
      entry({
        amount: 200,
        date: "2026-11-03T10:00:00.000Z",
        category: "Salary",
        type: "income",
      }),
    ]);
    expect(totals.expense[0]).toEqual({ name: "Food", value: 80 });
    expect(totals.income[0]).toEqual({ name: "Salary", value: 200 });
  });

  it("groups missing subcategories under Uncategorized", () => {
    const totals = subcategoryTotals(
      [
        entry({
          amount: 50,
          date: "2026-11-01T10:00:00.000Z",
          category: "Food",
          subcategory: "Groceries",
        }),
        entry({
          amount: 25,
          date: "2026-11-02T10:00:00.000Z",
          category: "Food",
        }),
      ],
      "Food",
    );
    expect(totals).toEqual([
      { name: "Groceries", value: 50 },
      { name: "Uncategorized", value: 25 },
    ]);
  });

  it("merges legacy consolidated categories, subcategories, and case variants", () => {
    const catTotals = categoryTotals([
      entry({
        amount: 100,
        date: "2026-11-01T10:00:00.000Z",
        category: "Health",
      }),
      entry({
        amount: 50,
        date: "2026-11-02T10:00:00.000Z",
        category: "Personal Care",
      }),
      entry({
        amount: 25,
        date: "2026-11-03T10:00:00.000Z",
        category: "health & care",
      }),
    ]);
    expect(catTotals.expense).toEqual([{ name: "Health & Care", value: 175 }]);

    const foodSubs = subcategoryTotals(
      [
        entry({
          amount: 40,
          date: "2026-11-01T10:00:00.000Z",
          category: "Food",
          subcategory: "Coffee & Tea",
        }),
        entry({
          amount: 60,
          date: "2026-11-02T10:00:00.000Z",
          category: "Food",
          subcategory: "Drinks",
        }),
        entry({
          amount: 30,
          date: "2026-11-03T10:00:00.000Z",
          category: "Food",
          subcategory: "snacks",
        }),
        entry({
          amount: 20,
          date: "2026-11-04T10:00:00.000Z",
          category: "Food",
          subcategory: "Bakery",
        }),
      ],
      "Food",
    );
    expect(foodSubs).toEqual([
      { name: "Drinks", value: 100 },
      { name: "Snacks", value: 50 },
    ]);

    const healthSubs = subcategoryTotals(
      [
        entry({
          amount: 80,
          date: "2026-11-01T10:00:00.000Z",
          category: "Health",
          subcategory: "Doctor",
        }),
        entry({
          amount: 40,
          date: "2026-11-02T10:00:00.000Z",
          category: "Health & Care",
          subcategory: "Lab Tests",
        }),
        entry({
          amount: 30,
          date: "2026-11-03T10:00:00.000Z",
          category: "Personal Care",
          subcategory: "Grooming",
        }),
      ],
      "Health & Care",
    );
    expect(healthSubs).toEqual([
      { name: "Doctor & Labs", value: 120 },
      { name: "Grooming & Salon", value: 30 },
    ]);
  });
});

describe("annualMonthlyBreakdown", () => {
  it("produces 12 months with net computed", () => {
    const months = annualMonthlyBreakdown(
      [
        entry({
          amount: 500,
          date: "2026-03-01T10:00:00.000Z",
          type: "income",
        }),
        entry({ amount: 200, date: "2026-03-05T10:00:00.000Z" }),
      ],
      2026,
    );
    expect(months).toHaveLength(12);
    expect(months[2]).toMatchObject({ income: 500, expense: 200, net: 300 });
  });

  it("honors monthStartDay when bucketing periods", () => {
    // With monthStartDay=10, a Jan 5 entry belongs to the December period.
    const months = annualMonthlyBreakdown(
      [
        entry({ amount: 90, date: "2026-01-05T10:00:00.000Z" }),
        entry({ amount: 10, date: "2026-01-15T10:00:00.000Z" }),
      ],
      2026,
      10,
    );
    expect(months[0].expense).toBe(10); // Jan period only gets the Jan 15 entry
    // The Jan 5 entry lands in the Dec-2025 period, outside this chart.
  });

  it("attributes prior-calendar-month entries to their period year", () => {
    const months = annualMonthlyBreakdown(
      [entry({ amount: 90, date: "2027-01-05T10:00:00.000Z" })],
      2026,
      10,
    );
    expect(months[11].expense).toBe(90); // Dec 2026 period
  });
});

describe("availableYears", () => {
  it("includes the current year even without data and sorts descending", () => {
    const years = availableYears(
      [entry({ amount: 1, date: "2023-06-01T10:00:00.000Z" })],
      1,
    );
    expect(years[0]).toBe(new Date().getFullYear());
    expect(years).toContain(2023);
  });

  it("derives years from billing periods when monthStartDay shifts entries", () => {
    const years = availableYears(
      [entry({ amount: 1, date: "2027-01-05T10:00:00.000Z" })],
      10,
    );
    expect(years).toContain(2026); // Jan 5 2027 → Dec 2026 period
  });
});

describe("budgetProgress", () => {
  it("only includes categories with a configured budget", () => {
    const progress = budgetProgress(
      [
        entry({
          amount: 380,
          date: "2026-11-01T10:00:00.000Z",
          category: "Food",
        }),
      ],
      settings,
    );
    expect(progress).toHaveLength(1);
    expect(progress[0]).toMatchObject({
      name: "Food",
      spent: 380,
      budget: 400,
      status: "near",
    });
  });

  it("flags over-budget categories", () => {
    const progress = budgetProgress(
      [
        entry({
          amount: 450,
          date: "2026-11-01T10:00:00.000Z",
          category: "Food",
        }),
      ],
      settings,
    );
    expect(progress[0].status).toBe("over");
  });

  it("returns nothing when budget tracking is disabled", () => {
    const progress = budgetProgress(
      [
        entry({
          amount: 380,
          date: "2026-11-01T10:00:00.000Z",
          category: "Food",
        }),
      ],
      { ...settings, trackBudgets: false },
    );
    expect(progress).toEqual([]);
  });
});
