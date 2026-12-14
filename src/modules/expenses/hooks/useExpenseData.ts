"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Expense } from "../components/types";

export interface CreateExpenseInput {
  // ExpensePayload fields minus defaults; dates as ISO strings.
  amount: number;
  description: string;
  category: string;
  date: string;
  type?: "income" | "expense";
  currency?: string;
  merchant?: string;
  account?: string;
  subcategory?: string;
  tags?: string[];
  is_recurring?: boolean;
  recurring_source_id?: string;
  receipt_url?: string;
}

export interface CreateExpenseOptions {
  /** Skip the full refetch after creating (batch imports refresh once at the end). */
  refetch?: boolean;
}

export interface UseExpenseDataResult {
  expenses: Expense[];
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  createExpense: (
    input: CreateExpenseInput,
    options?: CreateExpenseOptions,
  ) => Promise<Expense | null>;
  updateExpense: (
    id: string,
    input: Partial<CreateExpenseInput>,
  ) => Promise<boolean>;
  deleteExpense: (id: string) => Promise<boolean>;
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

/**
 * Headless data layer for the expenses module: fetch-all + CRUD through
 * /api/content. Keeps every tab free of fetching logic.
 */
export function useExpenseData(): UseExpenseDataResult {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  const latestFetch = useRef(0);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const refetch = useCallback(async () => {
    const request = ++latestFetch.current;
    const isCurrent = () => mounted.current && request === latestFetch.current;
    try {
      setLoading(true);
      const res = await fetch("/api/content?module_type=expense");
      const data = (await res.json()) as {
        error?: string;
        data?: Expense[];
      };
      if (!res.ok) {
        throw new Error(data.error || "Failed to fetch expenses");
      }
      if (!isCurrent()) return;
      setExpenses(data.data || []);
      setError(null);
    } catch (err) {
      if (!isCurrent()) return;
      console.error("Failed to fetch expenses:", err);
      // Keep the user-facing message friendly and stable; details go to console.
      setError("Couldn't load your expenses. Please try again.");
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  const createExpense = useCallback(
    async (
      input: CreateExpenseInput,
      options: CreateExpenseOptions = {},
    ): Promise<Expense | null> => {
      try {
        const res = await fetch("/api/content", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            module_type: "expense",
            is_public: false,
            payload: input,
          }),
        });
        const data = (await res.json()) as { error?: string; data?: Expense };
        if (!res.ok) {
          throw new Error(data.error || "Failed to save entry");
        }
        if (options.refetch !== false) {
          await refetch();
        }
        return data.data ?? null;
      } catch (err) {
        console.error("Failed to create expense:", err);
        setError(errorMessage(err, "Failed to create entry"));
        return null;
      }
    },
    [refetch],
  );

  const updateExpense = useCallback(
    async (
      id: string,
      input: Partial<CreateExpenseInput>,
    ): Promise<boolean> => {
      try {
        const res = await fetch(`/api/content/${id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            module_type: "expense",
            payload: input,
          }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
          throw new Error(data.error || "Failed to update entry");
        }
        await refetch();
        return true;
      } catch (err) {
        console.error("Failed to update expense:", err);
        setError(errorMessage(err, "Failed to update entry"));
        return false;
      }
    },
    [refetch],
  );

  const deleteExpense = useCallback(
    async (id: string): Promise<boolean> => {
      try {
        const res = await fetch(`/api/content/${id}`, { method: "DELETE" });
        if (!res.ok) throw new Error("Delete failed");
        await refetch();
        return true;
      } catch (err) {
        console.error("Failed to delete expense:", err);
        setError(errorMessage(err, "Failed to delete entry"));
        return false;
      }
    },
    [refetch],
  );

  return useMemo(
    () => ({
      expenses,
      loading,
      error,
      refetch,
      createExpense,
      updateExpense,
      deleteExpense,
    }),
    [
      expenses,
      loading,
      error,
      refetch,
      createExpense,
      updateExpense,
      deleteExpense,
    ],
  );
}
