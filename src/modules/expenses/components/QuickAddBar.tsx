"use client";

import { useId, useState } from "react";
import {
  ChevronDown,
  Plus,
  Loader2,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { ExpenseSettings } from "./types";
import { categoryNames } from "./types";
import type { QuickAddInput } from "../themes/registry";

interface QuickAddBarProps {
  settings: ExpenseSettings;
  onQuickAdd: (input: QuickAddInput) => Promise<boolean>;
  onOpenForm: () => void;
}

/**
 * One-row quick entry: amount + description + category. Saves with sensible
 * defaults (today's date, default account, type=expense). Full form remains
 * available via "Details".
 */
export default function QuickAddBar({
  settings,
  onQuickAdd,
  onOpenForm,
}: QuickAddBarProps) {
  const formId = useId();
  const [expanded, setExpanded] = useState(false);
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const availableCategories = categoryNames(settings);
  const [category, setCategory] = useState<string>(
    () => availableCategories[0] || "Other",
  );
  const selectedCategory = availableCategories.includes(category)
    ? category
    : availableCategories[0] || "Other";
  const [type, setType] = useState<"income" | "expense">("expense");
  const trackIncome = settings.trackIncome !== false;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(amount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError("Enter a valid amount");
      return;
    }
    if (description.trim().length < 2) {
      setError("Description is too short");
      return;
    }
    setError(null);
    setSaving(true);
    const ok = await onQuickAdd({
      amount: parsed,
      description: description.trim(),
      category: selectedCategory,
      type,
    });
    setSaving(false);
    if (ok) {
      setAmount("");
      setDescription("");
    } else {
      setError("Save failed — try the full form");
    }
  };

  return (
    <div>
      <div className="grid grid-cols-2 gap-2 md:hidden">
        <button
          type="button"
          onClick={onOpenForm}
          className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-zinc-50 px-2 text-sm font-semibold text-zinc-950 transition-colors hover:bg-zinc-200"
        >
          <Plus className="size-4" aria-hidden="true" />
          New entry
        </button>
        <button
          type="button"
          className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900/50 px-2 text-sm font-medium text-zinc-100 active:bg-zinc-800"
          aria-controls={formId}
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          Quick add
          <ChevronDown
            className={cn("size-4 text-zinc-400", expanded && "rotate-180")}
            aria-hidden="true"
          />
        </button>
      </div>
      <form
        id={formId}
        onSubmit={submit}
        className={cn(
          "surface flex-col items-stretch gap-2 p-3 md:flex lg:flex-row lg:flex-wrap",
          expanded ? "mt-2 flex md:mt-0" : "hidden",
        )}
        aria-label="Quick add expense"
      >
        <div className="hidden items-center px-2 text-sm font-semibold xl:flex">
          Quick add
        </div>
        <div className="flex p-0.5 bg-zinc-950 border border-zinc-800 rounded-xl self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setType("expense")}
            aria-pressed={type === "expense"}
            aria-label="Quick add expense"
            className={cn(
              "min-h-11 min-w-11 grid place-items-center rounded-lg transition-all",
              type === "expense"
                ? "bg-zinc-800 text-danger"
                : "text-zinc-600 hover:text-zinc-400",
            )}
          >
            <TrendingDown className="w-4 h-4" aria-hidden="true" />
          </button>
          {trackIncome && (
            <button
              type="button"
              onClick={() => setType("income")}
              aria-pressed={type === "income"}
              aria-label="Quick add income"
              className={cn(
                "min-h-11 min-w-11 grid place-items-center rounded-lg transition-all",
                type === "income"
                  ? "bg-zinc-800 text-success"
                  : "text-zinc-600 hover:text-zinc-400",
              )}
            >
              <TrendingUp className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-[minmax(6rem,0.65fr)_minmax(8rem,1.5fr)_minmax(7rem,1fr)] gap-2">
          <label className="sr-only" htmlFor="quick-add-amount">
            Amount
          </label>
          <input
            id="quick-add-amount"
            type="number"
            step="0.01"
            min="0.01"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            className="min-h-11 min-w-0 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-base font-semibold text-zinc-50 md:text-sm focus:outline-none focus:border-accent transition-colors"
          />
          <label className="sr-only" htmlFor="quick-add-description">
            Description
          </label>
          <input
            id="quick-add-description"
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={200}
            placeholder="What was it for?"
            className="min-h-11 min-w-0 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-base text-zinc-50 md:text-sm focus:outline-none focus:border-accent transition-colors"
          />
          <label className="sr-only" htmlFor="quick-add-category">
            Category
          </label>
          <select
            id="quick-add-category"
            value={selectedCategory}
            onChange={(e) => setCategory(e.target.value)}
            className="min-h-11 min-w-0 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-base text-zinc-50 md:text-sm focus:outline-none focus:border-accent transition-colors cursor-pointer"
          >
            {availableCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {error && (
          <p
            role="alert"
            className="order-last basis-full text-xs font-medium text-danger"
          >
            {error}
          </p>
        )}

        <div className="flex gap-2 lg:self-auto">
          <button
            type="submit"
            disabled={saving}
            className="flex min-h-11 flex-1 items-center justify-center gap-1.5 px-4 py-2.5 bg-zinc-50 hover:bg-zinc-200 text-zinc-950 rounded-xl text-sm font-semibold transition-colors disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Plus className="w-4 h-4" aria-hidden="true" />
            )}
            Add
          </button>
          <button
            type="button"
            onClick={onOpenForm}
            className="hidden min-h-11 px-3 py-2.5 bg-zinc-950 md:block border border-zinc-800 hover:border-zinc-600 text-zinc-400 hover:text-zinc-50 rounded-xl text-sm font-semibold transition-colors"
          >
            Details
          </button>
        </div>
      </form>
    </div>
  );
}
