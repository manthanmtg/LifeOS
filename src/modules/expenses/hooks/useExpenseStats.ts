"use client";

import { useMemo } from "react";
import type { Expense, ExpenseSettings } from "../components/types";
import {
  budgetProgress,
  categoryTotals,
  computePeriodStats,
  entriesInPeriod,
  tagTotals,
  walletTotals,
  type BudgetProgress,
  type CategoryTotal,
  type Period,
  type PeriodStats,
  type TagTotal,
  type WalletData,
} from "../lib/stats";

export interface UseExpenseStatsResult {
  /** All entries falling inside the viewed period (monthStartDay-aware). */
  periodEntries: Expense[];
  stats: PeriodStats;
  wallets: WalletData[];
  categories: { income: CategoryTotal[]; expense: CategoryTotal[] };
  tags: TagTotal[];
  budgets: BudgetProgress[];
}

/**
 * Headless stats for a viewed period. Pure presentation themes consume this —
 * no theme ever does math of its own.
 */
export function useExpenseStats(
  expenses: Expense[],
  settings: ExpenseSettings,
  period: Period,
): UseExpenseStatsResult {
  const monthStartDay = settings.monthStartDay || 1;

  const periodEntries = useMemo(
    () => entriesInPeriod(expenses, period, monthStartDay),
    [expenses, period, monthStartDay],
  );

  const currencyExpenses = useMemo(
    () =>
      expenses.filter(
        ({ payload }) =>
          (payload.currency || "USD") === settings.defaultCurrency,
      ),
    [expenses, settings.defaultCurrency],
  );
  const currencyEntries = useMemo(
    () => entriesInPeriod(currencyExpenses, period, monthStartDay),
    [currencyExpenses, period, monthStartDay],
  );

  const stats = useMemo(
    () => computePeriodStats(currencyExpenses, period, settings),
    [currencyExpenses, period, settings],
  );

  const wallets = useMemo(
    () => walletTotals(currencyEntries),
    [currencyEntries],
  );

  const categories = useMemo(
    () => categoryTotals(currencyEntries),
    [currencyEntries],
  );

  const tags = useMemo(() => tagTotals(currencyEntries), [currencyEntries]);

  const budgets = useMemo(
    () => budgetProgress(currencyEntries, settings),
    [currencyEntries, settings],
  );

  return { periodEntries, stats, wallets, categories, tags, budgets };
}
