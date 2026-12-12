"use client";

import { useMemo } from "react";
import { DollarSign } from "lucide-react";
import { cn } from "@/lib/utils";
import { currencySymbol, getCategoryColor } from "./lib/format";
import { canonicalExpenseCategory } from "./lib/settings-migration";

interface Expense {
  _id: string;
  payload: {
    amount: number;
    currency: string;
    description: string;
    category: string;
    date: string;
  };
}

export default function ExpensesPublicView({
  items,
}: {
  items: Record<string, unknown>[];
}) {
  const expenses = useMemo(
    () =>
      (items as unknown as Expense[])
        .map((expense) => ({
          ...expense,
          displayDate: new Date(expense.payload.date).toLocaleDateString(),
          sortTime: new Date(expense.payload.date).getTime(),
        }))
        .sort((a, b) => b.sortTime - a.sortTime),
    [items],
  );

  if (expenses.length === 0) {
    return (
      <div className="text-center text-zinc-500 py-20">
        <DollarSign className="w-10 h-10 mx-auto mb-3 opacity-30" />
        <p>No expenses shared yet.</p>
      </div>
    );
  }

  const total = expenses.reduce((s, e) => s + e.payload.amount, 0);
  const catTotals = new Map<string, { name: string; value: number }>();
  expenses.forEach((e) => {
    const name = canonicalExpenseCategory(e.payload.category) || "Other";
    const key = name.toLowerCase();
    const existing = catTotals.get(key);
    if (existing) {
      existing.value += e.payload.amount;
    } else {
      catTotals.set(key, { name, value: e.payload.amount });
    }
  });
  const cats = [...catTotals.values()]
    .map((c) => [c.name, c.value] as [string, number])
    .sort((a, b) => b[1] - a[1]);
  const allCategoryNames = cats.map(([cat]) => cat);
  const sym = (currency: string) => currencySymbol(currency);

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_2fr] lg:items-start">
      <div className="surface lg:col-span-2 p-5 flex items-center justify-between">
        <span className="text-sm text-zinc-400">
          {expenses.length} expenses
        </span>
        <span className="text-xl font-semibold tabular-nums text-zinc-50">
          {sym(expenses[0].payload.currency)}
          {total.toFixed(2)}
        </span>
      </div>
      <div className="surface p-5">
        <h3 className="text-sm font-medium text-zinc-400 mb-3">By Category</h3>
        <div className="space-y-2">
          {cats.map(([cat, amount]) => (
            <div
              key={cat}
              className="flex items-center justify-between text-sm"
            >
              <span
                className={cn(
                  "px-2 py-0.5 rounded-md text-xs font-medium",
                  getCategoryColor(cat, allCategoryNames),
                )}
              >
                {cat}
              </span>
              <span className="text-zinc-300">
                {sym(expenses[0].payload.currency)}
                {amount.toFixed(2)}
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className="space-y-2">
        {expenses.slice(0, 20).map((exp) => (
          <div
            key={exp._id}
            className="surface p-4 flex items-center gap-4 hover:border-zinc-700 transition-colors"
          >
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-zinc-50 truncate">
                {exp.payload.description}
              </p>
              <div className="flex items-center gap-2 mt-1">
                <span
                  className={cn(
                    "text-xs px-2 py-0.5 rounded-md font-medium",
                    getCategoryColor(exp.payload.category, allCategoryNames),
                  )}
                >
                  {exp.payload.category}
                </span>
                <span className="text-xs text-zinc-500">{exp.displayDate}</span>
              </div>
            </div>
            <span className="text-xl font-semibold tabular-nums text-zinc-50 whitespace-nowrap">
              {sym(exp.payload.currency)}
              {exp.payload.amount.toFixed(2)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
