"use client";

import { useState, useEffect, useRef } from "react";
import {
  X,
  Check,
  Tag as TagIcon,
  Building,
  Wallet,
  Zap,
  Calendar,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Repeat,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Expense,
  ExpenseSettings,
  Prediction,
  categoryNames,
  subcategoriesFor,
} from "./types";
import type { CreateExpenseInput } from "../hooks/useExpenseData";
import { trackEvent } from "@/lib/analytics";
import { cn } from "@/lib/utils";
import { useDialogAccessibility } from "@/components/ui/Dialog";
import { ACCOUNTS, currencySymbol } from "../lib/format";

interface ExpenseFormProps {
  expenses: Expense[];
  settings: ExpenseSettings;
  editingId: string | null;
  onClose: () => void;
  onSave: (input: CreateExpenseInput) => Promise<boolean>;
}

export default function ExpenseForm({
  expenses,
  settings,
  editingId,
  onClose,
  onSave,
}: ExpenseFormProps) {
  const currency =
    expenses.find(({ _id }) => _id === editingId)?.payload.currency ??
    settings.defaultCurrency;
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [merchant, setMerchant] = useState("");
  const [account, setAccount] = useState<Prediction["account"]>(
    settings.defaultAccount || "UPI",
  );
  const [category, setCategory] = useState<string>(
    () => categoryNames(settings)[0] || "Other",
  );
  const [subcategory, setSubcategory] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [type, setType] = useState<"income" | "expense">("expense");
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurringSourceId, setRecurringSourceId] = useState<
    string | undefined
  >(undefined);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [autoPosted, setAutoPosted] = useState(false);
  const amountInputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useDialogAccessibility({
    isOpen: true,
    onClose,
    initialFocusRef: amountInputRef,
  });

  const [suggestions, setSuggestions] = useState<
    (Prediction & { type: "income" | "expense" })[]
  >([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  useEffect(() => {
    if (editingId) {
      const exp = expenses.find((e) => e._id === editingId);
      if (exp) {
        setAmount(exp.payload.amount.toString());
        setDescription(exp.payload.description);
        setMerchant(exp.payload.merchant || "");
        setAccount(exp.payload.account || settings.defaultAccount || "UPI");
        setCategory(exp.payload.category);
        setSubcategory(exp.payload.subcategory || "");
        setTags(exp.payload.tags || []);
        setDate(exp.payload.date.slice(0, 10));
        setType(exp.payload.type || "expense");
        setIsRecurring(exp.payload.is_recurring);
        setRecurringSourceId(exp.payload.recurring_source_id);
        setAutoPosted(!!exp.payload.recurring_source_id);
      }
    } else {
      // Fresh entry: clear any provenance carried over from a previous edit.
      setRecurringSourceId(undefined);
      setAutoPosted(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingId]);

  useEffect(() => {
    if (description.length < 2) {
      setSuggestions((current) => (current.length > 0 ? [] : current));
      return;
    }

    const query = description.toLowerCase();
    const sorted = expenses
      .filter((e) => e.payload.description.toLowerCase().includes(query))
      .reduce(
        (acc, e) => {
          const key = `${e.payload.description}|${e.payload.category}|${e.payload.type || "expense"}`;
          const existing = acc.find((x) => x.key === key);
          if (existing) {
            existing.count++;
          } else {
            acc.push({
              key,
              count: 1,
              p: {
                description: e.payload.description,
                merchant: e.payload.merchant,
                account: e.payload.account || "UPI",
                category: e.payload.category,
                subcategory: e.payload.subcategory,
                tags: e.payload.tags || [],
                type: e.payload.type || "expense",
                frequency: 1,
              },
            });
          }
          return acc;
        },
        [] as {
          key: string;
          count: number;
          p: Prediction & { type: "income" | "expense" };
        }[],
      )
      .sort((a, b) => b.count - a.count)
      .slice(0, 5)
      .map((x) => x.p);

    setSuggestions(sorted);
    setShowSuggestions(sorted.length > 0);
  }, [description, expenses]);

  const applyPrediction = (p: Prediction & { type: "income" | "expense" }) => {
    setDescription(p.description);
    setMerchant(p.merchant || "");
    setAccount(p.account);
    setCategory(p.category);
    setSubcategory(p.subcategory || "");
    setTags(p.tags);
    setType(p.type);
    setShowSuggestions(false);
  };

  const handleAddTag = () => {
    const t = tagInput.trim();
    if (t && tags.length < 20 && !tags.includes(t)) {
      setTags([...tags, t]);
      setTagInput("");
    }
  };

  const buildPayload = (): CreateExpenseInput | string => {
    const parsedAmount = parseFloat(amount);
    if (!parsedAmount || parsedAmount <= 0) return "Invalid amount";
    if (description.trim().length < 2)
      return "Description must be at least 2 characters";

    const normalizedMerchant = merchant.trim();
    const normalizedSubcategory = subcategory.trim();

    return {
      amount: parsedAmount,
      currency,
      description: description.trim(),
      account,
      category,
      tags,
      date: new Date(date).toISOString(),
      type,
      is_recurring: isRecurring,
      // Auto-posted entries keep their provenance through edits.
      ...(recurringSourceId ? { recurring_source_id: recurringSourceId } : {}),
      ...(normalizedMerchant ? { merchant: normalizedMerchant } : {}),
      ...(normalizedSubcategory ? { subcategory: normalizedSubcategory } : {}),
    };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const payload = buildPayload();
    if (typeof payload === "string") return setError(payload);

    setIsSubmitting(true);
    try {
      const ok = await onSave(payload);
      if (!ok) throw new Error("save failed");

      trackEvent({
        module: "expenses",
        action: editingId ? `edit_${payload.type}` : `create_${payload.type}`,
        label: payload.category,
        value: payload.amount,
      });

      onClose();
    } catch {
      setError(`Failed to save ${type}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const subcategoryOptions = subcategoriesFor(settings, category);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-zinc-950/80 backdrop-blur-xl"
    >
      <motion.div
        ref={dialogRef}
        initial={{ scale: 0.9, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="expense-form-title"
        aria-describedby="expense-form-description"
        tabIndex={-1}
        className="bg-zinc-900 border border-zinc-800 w-full max-w-xl rounded-[2.5rem] shadow-2xl overflow-hidden"
      >
        <div className="p-8 border-b border-zinc-800 flex justify-between items-center bg-gradient-to-r from-accent/5 to-transparent">
          <div>
            <h2
              id="expense-form-title"
              className="text-2xl font-black text-zinc-50 tracking-tight"
            >
              {editingId
                ? `Refine ${type === "income" ? "Income" : "Expense"}`
                : "New Entry"}
            </h2>
            <p
              id="expense-form-description"
              className="text-zinc-500 text-xs font-bold uppercase tracking-widest mt-1"
            >
              Intelligent Autopilot Active
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close expense form"
            className="p-2 hover:bg-zinc-800 rounded-xl transition-colors"
          >
            <X className="w-6 h-6 text-zinc-500" aria-hidden="true" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-8 space-y-6 max-h-[70vh] overflow-y-auto custom-scrollbar"
        >
          {error && (
            <div className="p-4 bg-danger/10 border border-danger/20 rounded-2xl text-danger text-sm font-bold flex items-center gap-2 animate-shake">
              <Zap className="w-4 h-4" aria-hidden="true" /> {error}
            </div>
          )}

          {autoPosted && (
            <div className="p-3 bg-accent/10 border border-accent/20 rounded-2xl text-accent text-xs font-bold flex items-center gap-2">
              <Repeat className="w-3.5 h-3.5" aria-hidden="true" />
              Posted by a schedule. Edit the schedule separately to change
              future entries.
            </div>
          )}

          {/* Type Toggle */}
          <div className="flex p-1 bg-zinc-950 border border-zinc-800 rounded-2xl">
            <button
              type="button"
              onClick={() => setType("expense")}
              className={cn(
                "flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-black uppercase tracking-widest transition-all",
                type === "expense"
                  ? "bg-zinc-800 text-zinc-50 shadow-lg"
                  : "text-zinc-500 hover:text-zinc-300",
              )}
            >
              <TrendingDown
                className={cn(
                  "w-4 h-4 transition-colors",
                  type === "expense" ? "text-danger" : "text-zinc-500",
                )}
                aria-hidden="true"
              />
              Expense
            </button>
            <button
              type="button"
              onClick={() => setType("income")}
              className={cn(
                "flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-black uppercase tracking-widest transition-all",
                type === "income"
                  ? "bg-zinc-800 text-zinc-50 shadow-lg"
                  : "text-zinc-500 hover:text-zinc-300",
              )}
            >
              <TrendingUp
                className={cn(
                  "w-4 h-4 transition-colors",
                  type === "income" ? "text-success" : "text-zinc-500",
                )}
                aria-hidden="true"
              />
              Income
            </button>
          </div>

          {!editingId && suggestions.length > 0 && (
            <div className="space-y-3">
              <label className="text-xs font-black uppercase tracking-widest text-zinc-600 px-2 block">
                Frequent Patterns
              </label>
              <div className="grid grid-cols-2 gap-2">
                {suggestions.slice(0, 4).map((p, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => applyPrediction(p)}
                    className="flex flex-col items-start p-3 bg-zinc-950/20 border border-zinc-800 rounded-2xl hover:border-accent/40 hover:bg-accent/5 transition-all text-left group"
                  >
                    <div className="flex items-center gap-2 mb-1 w-full text-zinc-300">
                      <Zap
                        className={cn(
                          "w-3 h-3 shrink-0 transition-colors",
                          p.type === "income" ? "text-success" : "text-accent",
                        )}
                        aria-hidden="true"
                      />
                      <span className="text-xs font-black group-hover:text-zinc-50 truncate">
                        {p.description}
                      </span>
                    </div>
                    <div className="flex items-center justify-between w-full opacity-40 text-xs font-black uppercase tracking-tighter">
                      <span>{p.category}</span>
                      <span>{p.account}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="md:col-span-2">
              <label
                htmlFor="expense-amount"
                className="text-xs font-black uppercase tracking-widest text-zinc-500 px-2 block mb-2"
              >
                Amount
              </label>
              <div className="relative">
                <span
                  className={cn(
                    "absolute left-6 top-1/2 -translate-y-1/2 text-4xl font-black transition-colors",
                    type === "income" ? "text-success/50" : "text-zinc-700",
                  )}
                >
                  {currencySymbol(currency)}
                </span>
                <input
                  ref={amountInputRef}
                  id="expense-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className={cn(
                    "w-full bg-zinc-950 border border-zinc-800 rounded-3xl pl-16 pr-8 py-6 text-5xl font-black transition-all placeholder:text-zinc-900 focus:outline-none",
                    type === "income"
                      ? "text-success focus:border-success/40"
                      : "text-zinc-50 focus:border-accent",
                  )}
                />
              </div>
            </div>

            <div className="md:col-span-2 relative">
              <label
                htmlFor="expense-description"
                className="text-xs font-black uppercase tracking-widest text-zinc-500 px-2 block mb-2"
              >
                Description
              </label>
              <input
                id="expense-description"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                minLength={2}
                maxLength={200}
                placeholder={
                  type === "income"
                    ? "Where did this come from?"
                    : "What was this for?"
                }
                className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl px-5 py-4 text-zinc-50 focus:outline-none focus:border-accent transition-all"
              />
              <AnimatePresence>
                {showSuggestions && (
                  <motion.div
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 5 }}
                    className="absolute top-full left-0 right-0 z-10 mt-2 bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden p-1"
                  >
                    {suggestions.map((p, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => applyPrediction(p)}
                        className="w-full p-3 flex items-center justify-between hover:bg-zinc-800 rounded-xl transition-all group"
                      >
                        <div className="flex items-center gap-3">
                          <Zap
                            className={cn(
                              "w-3 h-3",
                              p.type === "income"
                                ? "text-success"
                                : "text-accent",
                            )}
                            aria-hidden="true"
                          />
                          <span className="text-sm font-bold text-zinc-300 group-hover:text-zinc-50">
                            {p.description}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span
                            className={cn(
                              "text-xs font-black uppercase px-2 py-0.5 rounded-lg border",
                              p.type === "income"
                                ? "bg-success/10 text-success border-success/20"
                                : "bg-zinc-800 text-zinc-500 border-zinc-700",
                            )}
                          >
                            {p.type}
                          </span>
                          <span className="text-xs font-black text-zinc-600 uppercase tracking-widest">
                            {p.category}
                          </span>
                        </div>
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div>
              <label
                htmlFor="expense-merchant"
                className="text-xs font-black uppercase tracking-widest text-zinc-500 px-2 block mb-2"
              >
                Merchant / Source
              </label>
              <div className="relative">
                <Building
                  className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-600"
                  aria-hidden="true"
                />
                <input
                  id="expense-merchant"
                  type="text"
                  value={merchant}
                  onChange={(e) => setMerchant(e.target.value)}
                  maxLength={100}
                  placeholder={
                    type === "income" ? "e.g. Employer" : "e.g. Amazon"
                  }
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl pl-11 pr-4 py-3 text-sm text-zinc-50 focus:outline-none focus:border-zinc-600 transition-all"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="expense-account"
                className="text-xs font-black uppercase tracking-widest text-zinc-500 px-2 block mb-2"
              >
                Account
              </label>
              <div className="relative">
                <Wallet
                  className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-600"
                  aria-hidden="true"
                />
                <select
                  id="expense-account"
                  value={account}
                  onChange={(e) =>
                    setAccount(e.target.value as Prediction["account"])
                  }
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl pl-11 pr-4 py-3 text-sm text-zinc-50 appearance-none focus:outline-none focus:border-zinc-600 transition-all"
                >
                  {ACCOUNTS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="expense-category"
                className="text-xs font-black uppercase tracking-widest text-zinc-500 px-2 block mb-2"
              >
                Category
              </label>
              <select
                id="expense-category"
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  setSubcategory("");
                }}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl px-5 py-3 text-sm text-zinc-50 appearance-none focus:outline-none focus:border-zinc-600 transition-all"
              >
                {categoryNames(settings).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="expense-subcategory"
                className="text-xs font-black uppercase tracking-widest text-zinc-500 px-2 block mb-2"
              >
                Subcategory
              </label>
              <input
                id="expense-subcategory"
                type="text"
                list="expense-subcategory-options"
                value={subcategory}
                onChange={(e) => setSubcategory(e.target.value)}
                maxLength={80}
                placeholder="Optional"
                className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl px-5 py-3 text-sm text-zinc-50 focus:outline-none focus:border-zinc-600 transition-all"
              />
              <datalist id="expense-subcategory-options">
                {subcategoryOptions.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>

            <div>
              <label
                htmlFor="expense-date"
                className="text-xs font-black uppercase tracking-widest text-zinc-500 px-2 block mb-2"
              >
                Date
              </label>
              <div className="relative">
                <Calendar
                  className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-600"
                  aria-hidden="true"
                />
                <input
                  id="expense-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl pl-11 pr-4 py-3 text-sm text-zinc-50 focus:outline-none focus:border-zinc-600 transition-all"
                />
              </div>
            </div>

            <div>
              <span className="text-xs font-black uppercase tracking-widest text-zinc-500 px-2 block mb-2">
                Recurring label
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={isRecurring}
                aria-label="Mark entry as recurring"
                disabled={autoPosted}
                onClick={() => setIsRecurring(!isRecurring)}
                className={cn(
                  "w-full flex items-center gap-3 bg-zinc-950 border rounded-2xl px-5 py-3 text-sm font-bold transition-all",
                  isRecurring
                    ? "border-accent/40 text-accent"
                    : "border-zinc-800 text-zinc-500 hover:text-zinc-300",
                )}
              >
                <Repeat className="w-4 h-4" aria-hidden="true" />
                {isRecurring ? "Marked as recurring" : "One-off entry"}
              </button>
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="expense-tags"
                className="text-xs font-black uppercase tracking-widest text-zinc-500 px-2 block mb-2"
              >
                Tags
              </label>
              <div className="flex flex-wrap gap-2 mb-3">
                {tags.map((t) => (
                  <span
                    key={t}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-accent/10 border border-accent/20 rounded-xl text-xs font-bold text-accent"
                  >
                    {t}
                    <button
                      type="button"
                      aria-label={`Remove tag ${t}`}
                      onClick={() => setTags(tags.filter((tag) => tag !== t))}
                    >
                      <X
                        className="w-3 h-3 hover:text-zinc-50"
                        aria-hidden="true"
                      />
                    </button>
                  </span>
                ))}
              </div>
              <div className="relative">
                <TagIcon
                  className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-600"
                  aria-hidden="true"
                />
                <input
                  id="expense-tags"
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  maxLength={50}
                  onKeyDown={(e) =>
                    e.key === "Enter" && (e.preventDefault(), handleAddTag())
                  }
                  placeholder="Add tags..."
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl pl-11 pr-4 py-3 text-sm text-zinc-50 focus:outline-none focus:border-zinc-600 transition-all"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 pt-6">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-4 px-6 bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-zinc-50 font-black text-xs uppercase tracking-[0.2em] rounded-2xl transition-all"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className={cn(
                "flex-[2] py-4 px-6 rounded-2xl transition-all flex items-center justify-center gap-2 shadow-xl font-black text-xs uppercase tracking-[0.2em] disabled:opacity-50",
                type === "income"
                  ? "bg-success hover:bg-success-muted text-zinc-50 shadow-success/20"
                  : "bg-accent hover:bg-accent-hover text-zinc-50 shadow-accent/20",
              )}
            >
              {isSubmitting ? (
                <RefreshCw
                  className="w-4 h-4 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <Check className="w-4 h-4 stroke-[3]" aria-hidden="true" />
              )}
              {editingId ? "Update Entry" : "Save Entry"}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
