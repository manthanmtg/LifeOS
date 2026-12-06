"use client";

import { useCallback, useMemo, useState } from "react";
import type { CategoryConfig, Expense, ExpenseType } from "../components/types";
import {
  canonicalExpenseCategory,
  canonicalExpenseSubcategory,
} from "../lib/settings-migration";

export interface ExpenseFilterState {
  search: string;
  type: ExpenseType | "all";
  category: string; // "all" or category name
  subcategory: string; // "all" or subcategory name
  account: string; // "all" or account name
  dateFrom: string; // YYYY-MM-DD or ""
  dateTo: string; // YYYY-MM-DD or ""
  minAmount: string; // "" or numeric string
  maxAmount: string;
}

export const EMPTY_FILTERS: ExpenseFilterState = {
  search: "",
  type: "all",
  category: "all",
  subcategory: "all",
  account: "all",
  dateFrom: "",
  dateTo: "",
  minAmount: "",
  maxAmount: "",
};

export interface UseExpenseFiltersResult {
  filters: ExpenseFilterState;
  setFilter: <K extends keyof ExpenseFilterState>(
    key: K,
    value: ExpenseFilterState[K],
  ) => void;
  clearAll: () => void;
  activeCount: number;
  filtered: Expense[];
}

/**
 * Headless filtering for the ledger: free-text search combined with type,
 * category/subcategory, account, amount range and date range. Results are
 * sorted newest first.
 */
export function useExpenseFilters(
  expenses: Expense[],
  initial: Partial<ExpenseFilterState> = {},
  settingsCategories?: CategoryConfig[],
): UseExpenseFiltersResult {
  const [filters, setFilters] = useState<ExpenseFilterState>({
    ...EMPTY_FILTERS,
    ...initial,
  });

  const setFilter = useCallback(
    <K extends keyof ExpenseFilterState>(
      key: K,
      value: ExpenseFilterState[K],
    ) => {
      setFilters((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );

  const clearAll = useCallback(() => setFilters({ ...EMPTY_FILTERS }), []);

  const activeCount = useMemo(
    () =>
      (Object.keys(EMPTY_FILTERS) as (keyof ExpenseFilterState)[]).filter(
        (key) => filters[key] !== EMPTY_FILTERS[key],
      ).length,
    [filters],
  );

  const filtered = useMemo(() => {
    const q = filters.search.toLowerCase().trim();
    const min = filters.minAmount === "" ? null : parseFloat(filters.minAmount);
    const max = filters.maxAmount === "" ? null : parseFloat(filters.maxAmount);
    const from = filters.dateFrom
      ? new Date(`${filters.dateFrom}T00:00:00.000Z`).getTime()
      : null;
    const to = filters.dateTo
      ? new Date(`${filters.dateTo}T23:59:59.999Z`).getTime()
      : null;

    return expenses
      .filter((e) => {
        const p = e.payload;
        if (q) {
          const haystack = [
            p.description,
            p.merchant || "",
            p.category,
            p.subcategory || "",
            (p.tags || []).join(" "),
            p.type || "expense",
          ]
            .join(" ")
            .toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        if (filters.type !== "all" && (p.type || "expense") !== filters.type)
          return false;
        const entryCat = canonicalExpenseCategory(
          p.category,
          settingsCategories,
        );
        if (
          filters.category !== "all" &&
          entryCat.toLowerCase() !== filters.category.toLowerCase()
        )
          return false;
        if (
          filters.subcategory !== "all" &&
          canonicalExpenseSubcategory(
            p.category,
            p.subcategory,
            settingsCategories,
          ).toLowerCase() !== filters.subcategory.toLowerCase()
        ) {
          return false;
        }
        if (
          filters.account !== "all" &&
          (p.account || "UPI") !== filters.account
        ) {
          return false;
        }
        const amount = p.amount;
        if (min !== null && Number.isFinite(min) && amount < min) return false;
        if (max !== null && Number.isFinite(max) && amount > max) return false;
        const t = new Date(p.date).getTime();
        if (from !== null && t < from) return false;
        if (to !== null && t > to) return false;
        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.payload.date).getTime() -
          new Date(a.payload.date).getTime(),
      );
  }, [expenses, filters, settingsCategories]);

  return { filters, setFilter, clearAll, activeCount, filtered };
}
