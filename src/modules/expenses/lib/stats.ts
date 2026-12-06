import type {
  CategoryConfig,
  Expense,
  ExpenseSettings,
} from "../components/types";
import {
  canonicalExpenseCategory,
  canonicalExpenseSubcategory,
} from "./settings-migration";
import { isValidTimeZone, zonedParts, zonedTimeToUtc } from "./timezone";

export interface Period {
  year: number;
  month: number; // 0-11
}

export interface WalletData {
  name: string;
  total: number;
  income: number;
  expense: number;
}

export interface PeriodStats {
  income: number;
  expense: number;
  net: number;
  expenseTrend: number; // % change vs previous period
  netTrend: number; // % change vs previous period
  budgetUsage: number; // % of monthly budget
  burnRate: number | null; // expense per elapsed day, null when no data
}

export interface CategoryTotal {
  name: string;
  value: number;
}

export interface TagTotal {
  name: string;
  income: number;
  expense: number;
  total: number;
}

export interface MonthBreakdown {
  name: string;
  income: number;
  expense: number;
  net: number;
}

export interface BudgetProgress {
  name: string;
  spent: number;
  budget: number;
  pct: number; // 0-∞, only when a budget exists
  status: "ok" | "near" | "over";
}

const DAY_MS = 24 * 60 * 60 * 1000;

interface DateParts {
  year: number;
  month: number; // 0-11
  day: number;
}

/**
 * Calendar parts of a stored ISO instant. With a `timeZone` the instant is
 * read in that zone; without one the legacy UTC reading is preserved.
 */
function partsFor(dateISO: string, timeZone?: string): DateParts {
  if (timeZone && isValidTimeZone(timeZone)) {
    const p = zonedParts(dateISO, timeZone);
    return { year: p.year, month: p.month, day: p.day };
  }
  const d = new Date(dateISO);
  if (Number.isNaN(d.getTime())) return { year: 1970, month: 0, day: 1 };
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth(),
    day: d.getUTCDate(),
  };
}

/** Shift a date into the billing period it belongs to, honoring monthStartDay. */
export function toPeriod(
  dateISO: string,
  monthStartDay = 1,
  timeZone?: string,
): Period {
  const { year, month, day } = partsFor(dateISO, timeZone);
  let periodYear = year;
  let periodMonth = month;
  if (day < monthStartDay) {
    periodMonth -= 1;
    if (periodMonth < 0) {
      periodMonth = 11;
      periodYear -= 1;
    }
  }
  return { year: periodYear, month: periodMonth };
}

export function samePeriod(a: Period, b: Period): boolean {
  return a.year === b.year && a.month === b.month;
}

export function previousPeriod(p: Period): Period {
  return p.month === 0
    ? { year: p.year - 1, month: 11 }
    : { year: p.year, month: p.month - 1 };
}

export function periodLabel(p: Period): string {
  return new Date(p.year, p.month, 1).toLocaleString("default", {
    month: "long",
    year: "numeric",
  });
}

/** Local calendar-day timestamp of a stored ISO date (no timezone drift). */
export function localDay(dateISO: string): Date {
  const d = new Date(dateISO);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function pctChange(current: number, previous: number): number {
  if (previous === 0) return 0;
  return ((current - previous) / Math.abs(previous)) * 100;
}

export function entriesInPeriod(
  expenses: Expense[],
  period: Period,
  monthStartDay = 1,
  timeZone?: string,
): Expense[] {
  return expenses.filter((e) =>
    samePeriod(toPeriod(e.payload.date, monthStartDay, timeZone), period),
  );
}

function sumType(entries: Expense[], type: "income" | "expense"): number {
  return entries
    .filter((e) => (e.payload.type || "expense") === type)
    .reduce((sum, e) => sum + e.payload.amount, 0);
}

export function computePeriodStats(
  expenses: Expense[],
  period: Period,
  settings: ExpenseSettings,
  today: Date = new Date(),
  timeZone?: string,
): PeriodStats {
  const monthStartDay = settings.monthStartDay || 1;
  const current = entriesInPeriod(expenses, period, monthStartDay, timeZone);
  const prev = entriesInPeriod(
    expenses,
    previousPeriod(period),
    monthStartDay,
    timeZone,
  );

  const income = sumType(current, "income");
  const expense = sumType(current, "expense");
  const prevIncome = sumType(prev, "income");
  const prevExpense = sumType(prev, "expense");
  const net = income - expense;
  const prevNet = prevIncome - prevExpense;

  let periodStart: number;
  let periodEnd: number;
  let todayStart: number;
  if (timeZone && isValidTimeZone(timeZone)) {
    const startISO = (year: number, month0: number) =>
      zonedTimeToUtc(
        `${year}-${String(month0 + 1).padStart(2, "0")}-${String(monthStartDay).padStart(2, "0")}T00:00`,
        timeZone,
      );
    periodStart = Date.parse(startISO(period.year, period.month));
    // month0+1 may be 12/13 — Date.UTC-style normalization inside the
    // parser rolls it over to the next year's correct month.
    periodEnd = Date.parse(startISO(period.year, period.month + 1));
    const todayParts = partsFor(today.toISOString(), timeZone);
    todayStart = Date.parse(startISO(todayParts.year, todayParts.month));
  } else {
    periodStart = Date.UTC(period.year, period.month, monthStartDay);
    periodEnd = Date.UTC(period.year, period.month + 1, monthStartDay);
    todayStart = Date.UTC(
      today.getUTCFullYear(),
      today.getUTCMonth(),
      today.getUTCDate(),
    );
  }
  const daysElapsed = Math.max(
    1,
    (Math.min(todayStart, periodEnd) - periodStart) / DAY_MS,
  );

  return {
    income,
    expense,
    net,
    expenseTrend: pctChange(expense, prevExpense),
    netTrend: pctChange(net, prevNet),
    budgetUsage:
      settings.monthlyBudget > 0 ? (expense / settings.monthlyBudget) * 100 : 0,
    burnRate: expense > 0 ? expense / daysElapsed : null,
  };
}

export function walletTotals(entries: Expense[]): WalletData[] {
  const order = [
    "UPI",
    "Credit Card",
    "Debit Card",
    "Bank Transfer",
    "Cash",
    "Other",
  ];
  const map = new Map<string, WalletData>();
  for (const e of entries) {
    const name = e.payload.account || "UPI";
    const wallet = map.get(name) ?? { name, total: 0, income: 0, expense: 0 };
    if ((e.payload.type || "expense") === "income") {
      wallet.income += e.payload.amount;
      wallet.total += e.payload.amount;
    } else {
      wallet.expense += e.payload.amount;
      wallet.total -= e.payload.amount;
    }
    map.set(name, wallet);
  }
  return order
    .filter((name) => map.has(name))
    .map((name) => map.get(name) as WalletData);
}

export function categoryTotals(
  entries: Expense[],
  settingsCategories?: CategoryConfig[],
): {
  income: CategoryTotal[];
  expense: CategoryTotal[];
} {
  const income = new Map<string, CategoryTotal>();
  const expense = new Map<string, CategoryTotal>();
  for (const e of entries) {
    const target =
      (e.payload.type || "expense") === "income" ? income : expense;
    const name =
      canonicalExpenseCategory(e.payload.category, settingsCategories) ||
      "Other";
    const key = name.toLowerCase();
    const existing = target.get(key);
    if (existing) {
      existing.value += e.payload.amount;
    } else {
      target.set(key, { name, value: e.payload.amount });
    }
  }
  const sortDesc = (m: Map<string, CategoryTotal>): CategoryTotal[] =>
    [...m.values()].sort((a, b) => b.value - a.value);
  return { income: sortDesc(income), expense: sortDesc(expense) };
}

export function subcategoryTotals(
  entries: Expense[],
  category: string,
  settingsCategories?: CategoryConfig[],
): CategoryTotal[] {
  const targetCat = canonicalExpenseCategory(
    category,
    settingsCategories,
  ).toLowerCase();
  const totals = new Map<string, CategoryTotal>();
  for (const e of entries) {
    const entryCat = canonicalExpenseCategory(
      e.payload.category,
      settingsCategories,
    ).toLowerCase();
    if (entryCat !== targetCat) continue;
    const name =
      canonicalExpenseSubcategory(
        e.payload.category,
        e.payload.subcategory,
        settingsCategories,
      ) || "Uncategorized";
    const key = name.toLowerCase();
    const existing = totals.get(key);
    if (existing) {
      existing.value += e.payload.amount;
    } else {
      totals.set(key, { name, value: e.payload.amount });
    }
  }
  return [...totals.values()].sort((a, b) => b.value - a.value);
}

export function tagTotals(entries: Expense[]): TagTotal[] {
  const tags = new Map<string, { income: number; expense: number }>();
  for (const e of entries) {
    for (const t of e.payload.tags || []) {
      const entry = tags.get(t) ?? { income: 0, expense: 0 };
      if ((e.payload.type || "expense") === "income") {
        entry.income += e.payload.amount;
      } else {
        entry.expense += e.payload.amount;
      }
      tags.set(t, entry);
    }
  }
  return [...tags.entries()]
    .map(([name, data]) => ({
      name,
      income: data.income,
      expense: data.expense,
      total: data.income + data.expense,
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 15);
}

export function annualMonthlyBreakdown(
  expenses: Expense[],
  year: number,
  monthStartDay = 1,
  timeZone?: string,
): MonthBreakdown[] {
  const months: MonthBreakdown[] = Array.from({ length: 12 }, (_, i) => ({
    name: new Date(year, i, 1).toLocaleString("default", { month: "short" }),
    income: 0,
    expense: 0,
    net: 0,
  }));
  for (const e of expenses) {
    // Bucket by billing period so analytics match the dashboard when
    // monthStartDay ≠ 1. Entries belonging to a period that starts in this
    // year are counted here, even if the entry's date spills into a
    // neighboring calendar month.
    const period = toPeriod(e.payload.date, monthStartDay, timeZone);
    if (period.year !== year) continue;
    if ((e.payload.type || "expense") === "income") {
      months[period.month].income += e.payload.amount;
    } else {
      months[period.month].expense += e.payload.amount;
    }
  }
  months.forEach((m) => {
    m.net = m.income - m.expense;
  });
  return months;
}

export function budgetProgress(
  entries: Expense[],
  settings: ExpenseSettings,
): BudgetProgress[] {
  if (settings.trackBudgets === false) return [];
  return settings.categories
    .filter((c) => (settings.categoryBudgets[c.name] || 0) > 0)
    .map((c) => {
      const budget = settings.categoryBudgets[c.name];
      const targetKey = c.name.toLowerCase();
      const spent = entries
        .filter(
          (e) =>
            canonicalExpenseCategory(
              e.payload.category,
              settings.categories,
            ).toLowerCase() === targetKey &&
            (e.payload.type || "expense") === "expense",
        )
        .reduce((sum, e) => sum + e.payload.amount, 0);
      const pct = (spent / budget) * 100;
      return {
        name: c.name,
        spent,
        budget,
        pct,
        status: pct > 100 ? "over" : pct > 85 ? "near" : "ok",
      } as BudgetProgress;
    });
}

/** Years that have at least one billing period of data, plus the current year, descending. */
export function availableYears(
  expenses: Expense[],
  monthStartDay = 1,
  timeZone?: string,
): number[] {
  const years = new Set<number>([new Date().getFullYear()]);
  for (const e of expenses) {
    const period = toPeriod(e.payload.date, monthStartDay, timeZone);
    if (!Number.isNaN(period.year)) years.add(period.year);
  }
  return [...years].sort((a, b) => b - a);
}
