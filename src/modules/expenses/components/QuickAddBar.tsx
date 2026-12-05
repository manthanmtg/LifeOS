"use client";

import { useState } from "react";
import { Plus, Loader2, TrendingDown, TrendingUp } from "lucide-react";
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
export default function QuickAddBar({ settings, onQuickAdd, onOpenForm }: QuickAddBarProps) {
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<string>(() => categoryNames(settings)[0] || "Other");
  const [type, setType] = useState<"income" | "expense">("expense");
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
      category,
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
    <form
      onSubmit={submit}
      className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-3 flex flex-col sm:flex-row items-stretch gap-2"
      aria-label="Quick add expense"
    >
      <div className="flex p-0.5 bg-zinc-950 border border-zinc-800 rounded-xl self-start sm:self-auto">
        <button
          type="button"
          onClick={() => setType("expense")}
          aria-pressed={type === "expense"}
          aria-label="Quick add expense"
          className={cn(
            "px-2.5 py-2 rounded-lg transition-all",
            type === "expense" ? "bg-zinc-800 text-danger" : "text-zinc-600 hover:text-zinc-400",
          )}
        >
          <TrendingDown className="w-4 h-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => setType("income")}
          aria-pressed={type === "income"}
          aria-label="Quick add income"
          className={cn(
            "px-2.5 py-2 rounded-lg transition-all",
            type === "income" ? "bg-zinc-800 text-success" : "text-zinc-600 hover:text-zinc-400",
          )}
        >
          <TrendingUp className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-[130px_1fr_150px] gap-2">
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
          className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm font-black text-zinc-50 focus:outline-none focus:border-accent transition-colors"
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
          className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-zinc-50 focus:outline-none focus:border-accent transition-colors"
        />
        <label className="sr-only" htmlFor="quick-add-category">
          Category
        </label>
        <select
          id="quick-add-category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-zinc-50 focus:outline-none focus:border-accent transition-colors appearance-none cursor-pointer"
        >
          {categoryNames(settings).map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <p role="alert" className="text-xs font-bold text-danger self-center">
          {error}
        </p>
      )}

      <div className="flex gap-2 self-start sm:self-auto">
        <button
          type="submit"
          disabled={saving}
          className="flex items-center gap-1.5 px-4 py-2.5 bg-accent hover:bg-accent-hover text-zinc-50 rounded-xl text-xs font-black uppercase tracking-widest transition-colors disabled:opacity-60"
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
          className="px-3 py-2.5 bg-zinc-950 border border-zinc-800 hover:border-zinc-600 text-zinc-400 hover:text-zinc-50 rounded-xl text-xs font-black uppercase tracking-widest transition-colors"
        >
          Details
        </button>
      </div>
    </form>
  );
}
