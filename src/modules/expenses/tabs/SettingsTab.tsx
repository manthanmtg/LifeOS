"use client";

import { useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Plus,
  Trash2,
  DollarSign,
  ChevronLeft,
  ChevronRight,
  Target,
  Globe,
  Settings as SettingsIcon,
  Palette,
  Tag as TagIcon,
  Wallet,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import { ExpenseSettings, CategoryConfig, Expense } from "../components/types";
import { THEME_LABELS } from "../themes/registry";
import { CURRENCIES, ACCOUNTS } from "../lib/format";
import { canonicalExpenseCategory } from "../lib/settings-migration";
import {
  resolveTimeZone,
  systemTimeZone,
  timeZoneOptions,
} from "../lib/timezone";
import ConfirmDialog from "../components/ConfirmDialog";
import { updateExpenseQuery } from "../lib/navigation";

interface SettingsTabProps {
  settings: ExpenseSettings;
  onUpdateSettings: (updates: Partial<ExpenseSettings>) => Promise<boolean>;
  /** Used to warn when deleting categories that still have entries. */
  expenses?: Expense[];
}

export default function SettingsTab({
  settings,
  onUpdateSettings,
  expenses = [],
}: SettingsTabProps) {
  const [newCategory, setNewCategory] = useState("");
  const openedSection = useRef<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingDeleteCategory, setPendingDeleteCategory] = useState<
    string | null
  >(null);
  const timeZones = useMemo(() => timeZoneOptions(), []);
  const systemTz = systemTimeZone();

  const handleUpdate = async (updates: Partial<ExpenseSettings>) => {
    setSaving(true);
    try {
      await onUpdateSettings(updates);
    } finally {
      setSaving(false);
    }
  };

  const usedCategories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of expenses) {
      const cat = canonicalExpenseCategory(
        e.payload.category,
        settings.categories,
      );
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    return counts;
  }, [expenses, settings.categories]);

  const addCategory = () => {
    const cat = newCategory.trim();
    if (
      cat &&
      !settings.categories.some(
        (c) => c.name.toLowerCase() === cat.toLowerCase(),
      )
    ) {
      handleUpdate({
        categories: [...settings.categories, { name: cat, subcategories: [] }],
      });
      setNewCategory("");
    }
  };

  const renameCategory = (oldName: string, next: string) => {
    const name = next.trim();
    if (
      !name ||
      name === oldName ||
      settings.categories.some(
        (c) =>
          c.name !== oldName && c.name.toLowerCase() === name.toLowerCase(),
      )
    ) {
      return;
    }
    const categories = settings.categories.map((c) =>
      c.name === oldName ? { ...c, name } : c,
    );
    const categoryBudgets = { ...settings.categoryBudgets };
    if (categoryBudgets[oldName] !== undefined) {
      categoryBudgets[name] = categoryBudgets[oldName];
      delete categoryBudgets[oldName];
    }
    handleUpdate({ categories, categoryBudgets });
  };

  const confirmDeleteCategory = async () => {
    if (!pendingDeleteCategory) return;
    const categories = settings.categories.filter(
      (c) => c.name !== pendingDeleteCategory,
    );
    const categoryBudgets = { ...settings.categoryBudgets };
    delete categoryBudgets[pendingDeleteCategory];
    await handleUpdate({ categories, categoryBudgets });
    setPendingDeleteCategory(null);
  };

  const setSubcategories = (category: CategoryConfig, subs: string[]) => {
    handleUpdate({
      categories: settings.categories.map((c) =>
        c.name === category.name ? { ...c, subcategories: subs } : c,
      ),
    });
  };

  const pendingDeleteUsage = pendingDeleteCategory
    ? usedCategories.get(pendingDeleteCategory) || 0
    : 0;

  const sections = [
    {
      id: "theme",
      label: "Dashboard theme",
      icon: Palette,
      detail: THEME_LABELS[settings.theme].label,
    },
    {
      id: "categories",
      label: "Categories",
      icon: TagIcon,
      detail: `${settings.categories.length} categories`,
    },
    {
      id: "budgets",
      label: "Budgets",
      icon: Target,
      detail: !settings.trackBudgets
        ? "Tracking off"
        : settings.monthlyBudget > 0
          ? "Monthly budget set"
          : "Tracking on",
    },
    {
      id: "general",
      label: "General",
      icon: SettingsIcon,
      detail: `${settings.defaultCurrency} · ${settings.defaultAccount}`,
    },
  ];
  const searchParams = useSearchParams();
  const activeSection = sections.find(
    ({ id }) => id === searchParams?.get("expenseSection"),
  );

  return (
    <div className="space-y-3 max-lg:[&_input:not([type=checkbox])]:min-h-11 max-lg:[&_input:not([type=checkbox])]:text-base max-lg:[&_select]:min-h-11 max-lg:[&_select]:text-base lg:space-y-8">
      <div className="lg:hidden">
        {activeSection ? (
          <button
            type="button"
            onClick={() => {
              if (openedSection.current === activeSection.id)
                window.history.back();
              else updateExpenseQuery({ expenseSection: null }, true);
            }}
            className="flex min-h-11 items-center gap-2 rounded-xl pr-3 text-sm font-medium text-accent hover:underline"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
            Expense settings
          </button>
        ) : (
          <>
            <h2 className="mb-3 font-semibold text-xl text-zinc-50">
              Expense settings
            </h2>
            <div className="space-y-2">
              {sections.map(({ id, label, icon: Icon, detail }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    openedSection.current = id;
                    updateExpenseQuery({ expenseSection: id });
                  }}
                  className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-3 text-left hover:border-accent/50 active:bg-zinc-800"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-zinc-100">
                      {label}
                    </span>
                    <span className="mt-0.5 block text-xs text-zinc-400">
                      {detail}
                    </span>
                  </span>
                  <ChevronRight
                    className="size-4 shrink-0 text-zinc-400"
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      {/* Theme picker — compact segmented control */}
      <section
        className={cn(
          "bg-zinc-900 border border-zinc-800 rounded-2xl p-4 sm:p-6",
          activeSection?.id !== "theme" && "max-lg:hidden",
        )}
      >
        <h3 className="text-sm font-semibold text-zinc-50 tracking-normal flex items-center gap-2">
          <Palette className="w-4 h-4 text-accent" aria-hidden="true" /> Theme
        </h3>
        <div
          className="mt-4 grid gap-3 sm:grid-cols-3"
          role="radiogroup"
          aria-label="Dashboard theme"
        >
          {(Object.keys(THEME_LABELS) as (keyof typeof THEME_LABELS)[]).map(
            (id) => {
              const active = settings.theme === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  title={THEME_LABELS[id].description}
                  onClick={() => handleUpdate({ theme: id })}
                  className={cn(
                    "p-3 rounded-xl text-left border text-sm font-semibold transition-colors min-h-11",
                    active
                      ? "bg-accent/10 border-accent text-zinc-50"
                      : "border-zinc-800 text-zinc-300 hover:border-accent",
                  )}
                >
                  {THEME_LABELS[id].label}
                  <span
                    aria-hidden
                    className="mt-1 block text-xs font-normal leading-relaxed text-zinc-400"
                  >
                    {THEME_LABELS[id].description}
                  </span>
                </button>
              );
            },
          )}
        </div>
      </section>

      <div
        className={cn(
          "grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6",
          (!activeSection || activeSection.id === "theme") && "max-lg:hidden",
        )}
      >
        {/* Categories & Subcategories */}
        <section
          className={cn(
            "lg:col-span-2 bg-zinc-900 border border-zinc-800 rounded-2xl p-4 sm:p-6",
            activeSection?.id !== "categories" && "max-lg:hidden",
          )}
        >
          <h3 className="text-xl font-semibold text-zinc-50 tracking-tight flex items-center gap-2 mb-2">
            <TagIcon className="w-5 h-5 text-accent" aria-hidden="true" />{" "}
            Categories &amp; Subcategories
          </h3>
          <p className="text-zinc-500 text-xs font-bold tracking-normal mb-8">
            Group entries with optional subcategories
          </p>

          <div className="flex gap-3 mb-6">
            <label htmlFor="new-expense-category" className="sr-only">
              New expense category
            </label>
            <input
              id="new-expense-category"
              type="text"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              maxLength={80}
              onKeyDown={(e) => e.key === "Enter" && addCategory()}
              placeholder="Add new category..."
              className="min-w-0 flex-1 bg-zinc-950 border border-zinc-800 rounded-2xl px-5 py-3 text-sm text-zinc-50 focus:outline-none focus:border-accent transition-all"
            />
            <button
              type="button"
              onClick={addCategory}
              disabled={saving}
              className="min-h-11 px-3 lg:px-6 py-3 bg-accent text-zinc-50 rounded-2xl font-semibold text-xs tracking-normal hover:bg-accent-hover transition-all flex items-center gap-2 shadow-lg shadow-accent/20"
            >
              <Plus className="w-4 h-4 stroke-[3]" aria-hidden="true" /> Add
            </button>
          </div>

          <div className="space-y-3">
            <AnimatePresence initial={false}>
              {settings.categories.map((cat) => (
                <motion.div
                  key={cat.name}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="group bg-zinc-950/50 border border-zinc-800 rounded-2xl p-4 hover:border-zinc-700 transition-all"
                >
                  <div className="flex items-center justify-between gap-3">
                    <input
                      type="text"
                      value={cat.name}
                      aria-label={`Rename category ${cat.name}`}
                      onChange={(e) => renameCategory(cat.name, e.target.value)}
                      maxLength={80}
                      className="bg-transparent text-sm font-bold text-zinc-200 focus:outline-none focus:text-zinc-50 focus:bg-zinc-900 rounded-lg px-2 py-1 -ml-2 flex-1 min-w-0"
                    />
                    <span className="text-xs font-semibold tracking-normal text-zinc-600 shrink-0">
                      {usedCategories.get(cat.name) || 0} entries
                    </span>
                    <button
                      type="button"
                      onClick={() => setPendingDeleteCategory(cat.name)}
                      aria-label={`Remove category ${cat.name}`}
                      title={`Remove ${cat.name}`}
                      className="grid size-11 place-items-center text-zinc-400 hover:text-danger transition-all shrink-0 lg:size-auto lg:p-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <SubcategoryEditor category={cat} onSet={setSubcategories} />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </section>

        {/* Right column */}
        <div
          className={cn(
            "space-y-8",
            activeSection?.id === "categories" && "max-lg:hidden",
          )}
        >
          {/* Budgets */}
          <section
            className={cn(
              "bg-zinc-900 border border-zinc-800 rounded-2xl p-4 sm:p-6 space-y-6",
              activeSection?.id !== "budgets" && "max-lg:hidden",
            )}
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-zinc-50 tracking-normal flex items-center gap-2">
                <Target className="w-4 h-4 text-accent" aria-hidden="true" />{" "}
                Budgets
              </h3>
              <button
                type="button"
                role="switch"
                aria-checked={settings.trackBudgets !== false}
                aria-label="Track budgets"
                onClick={() =>
                  handleUpdate({
                    trackBudgets: settings.trackBudgets === false,
                  })
                }
                className={cn(
                  "flex items-center gap-2 px-3 py-1.5 bg-zinc-950 border rounded-xl text-xs font-bold transition-all cursor-pointer",
                  settings.trackBudgets !== false
                    ? "border-success/40 text-success"
                    : "border-zinc-800 text-zinc-500 hover:text-zinc-300",
                )}
              >
                <span
                  className={cn(
                    "relative h-4 w-7 shrink-0 rounded-full transition-colors",
                    settings.trackBudgets !== false
                      ? "bg-success/40"
                      : "bg-zinc-700",
                  )}
                >
                  <span
                    className={cn(
                      "absolute top-0.5 h-3 w-3 rounded-full bg-zinc-50 transition-all",
                      settings.trackBudgets !== false ? "left-3.5" : "left-0.5",
                    )}
                  />
                </span>
                {settings.trackBudgets !== false ? "On" : "Off"}
              </button>
            </div>
            {settings.trackBudgets === false && (
              <p className="text-xs text-zinc-500">
                Budget tracking is off — budget cards are hidden across the
                dashboard, analytics and widget. Saved budgets are kept.
              </p>
            )}
            {settings.trackBudgets !== false && (
              <>
                <div>
                  <label
                    htmlFor="overall-budget"
                    className="text-xs font-semibold tracking-normal text-zinc-600 block mb-2 px-1"
                  >
                    Overall Monthly Budget
                  </label>
                  <input
                    id="overall-budget"
                    type="number"
                    min="0"
                    value={settings.monthlyBudget}
                    onChange={(e) =>
                      handleUpdate({
                        monthlyBudget: parseFloat(e.target.value) || 0,
                      })
                    }
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl px-4 py-3 text-sm text-zinc-50 focus:outline-none focus:border-zinc-600 transition-all"
                  />
                </div>

                <div className="space-y-3">
                  <p className="text-xs font-semibold tracking-normal text-zinc-600 px-1">
                    Per-category budgets
                  </p>
                  {settings.categories.map((c) => (
                    <div key={c.name} className="flex items-center gap-3">
                      <span className="flex-1 text-xs font-bold text-zinc-400 truncate">
                        {c.name}
                      </span>
                      <label className="sr-only" htmlFor={`budget-${c.name}`}>
                        Budget for {c.name}
                      </label>
                      <input
                        id={`budget-${c.name}`}
                        type="number"
                        min="0"
                        value={settings.categoryBudgets[c.name] ?? ""}
                        onChange={(e) =>
                          handleUpdate({
                            categoryBudgets: {
                              ...settings.categoryBudgets,
                              [c.name]: parseFloat(e.target.value) || 0,
                            },
                          })
                        }
                        placeholder="0"
                        className="w-28 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-50 focus:outline-none focus:border-zinc-600 transition-all"
                      />
                    </div>
                  ))}
                  {settings.monthlyBudget > 0 &&
                    (() => {
                      const total = Object.values(
                        settings.categoryBudgets,
                      ).reduce((s, n) => s + n, 0);
                      const pct = Math.round(
                        (total / settings.monthlyBudget) * 100,
                      );
                      return (
                        <p
                          className={cn(
                            "text-xs font-semibold tracking-normal",
                            pct > 100 ? "text-warning" : "text-zinc-600",
                          )}
                        >
                          {pct}% of monthly budget allocated to categories
                        </p>
                      );
                    })()}
                </div>
              </>
            )}
          </section>

          {/* General */}
          <section
            className={cn(
              "bg-zinc-900 border border-zinc-800 rounded-2xl p-4 sm:p-6 space-y-6",
              activeSection?.id !== "general" && "max-lg:hidden",
            )}
          >
            <h3 className="text-sm font-semibold text-zinc-50 tracking-normal flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-accent" aria-hidden="true" />{" "}
              General
            </h3>

            <div>
              <label
                htmlFor="default-currency"
                className="text-xs font-semibold tracking-normal text-zinc-600 block mb-2 px-1"
              >
                Default Currency
              </label>
              <div className="relative">
                <Globe
                  className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-600"
                  aria-hidden="true"
                />
                <select
                  id="default-currency"
                  value={settings.defaultCurrency}
                  onChange={(e) =>
                    handleUpdate({ defaultCurrency: e.target.value })
                  }
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl pl-11 pr-4 py-3 text-sm text-zinc-50 appearance-none focus:outline-none focus:border-zinc-600 transition-all cursor-pointer"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="default-account"
                className="text-xs font-semibold tracking-normal text-zinc-600 block mb-2 px-1"
              >
                Default Account
              </label>
              <div className="relative">
                <Wallet
                  className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-600"
                  aria-hidden="true"
                />
                <select
                  id="default-account"
                  value={settings.defaultAccount}
                  onChange={(e) =>
                    handleUpdate({
                      defaultAccount: e.target
                        .value as ExpenseSettings["defaultAccount"],
                    })
                  }
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl pl-11 pr-4 py-3 text-sm text-zinc-50 appearance-none focus:outline-none focus:border-zinc-600 transition-all cursor-pointer"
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
                htmlFor="month-start-day"
                className="text-xs font-semibold tracking-normal text-zinc-600 block mb-2 px-1"
              >
                Month Starts On (day 1–28)
              </label>
              <input
                id="month-start-day"
                type="number"
                min="1"
                max="28"
                value={settings.monthStartDay}
                onChange={(e) =>
                  handleUpdate({
                    monthStartDay: Math.min(
                      28,
                      Math.max(1, parseInt(e.target.value, 10) || 1),
                    ),
                  })
                }
                className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl px-4 py-3 text-sm text-zinc-50 focus:outline-none focus:border-zinc-600 transition-all"
              />
            </div>

            <div>
              <span className="text-xs font-semibold tracking-normal text-zinc-600 block mb-2 px-1">
                Track Income
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={settings.trackIncome !== false}
                aria-label="Track income"
                onClick={() =>
                  handleUpdate({ trackIncome: settings.trackIncome === false })
                }
                className={cn(
                  "w-full flex items-center justify-between gap-3 bg-zinc-950 border rounded-2xl px-4 py-3 text-sm font-bold transition-all cursor-pointer",
                  settings.trackIncome !== false
                    ? "border-success/40 text-success"
                    : "border-zinc-800 text-zinc-500 hover:text-zinc-300",
                )}
              >
                <span>
                  {settings.trackIncome !== false
                    ? "Income tracking on"
                    : "Expenses only"}
                </span>
                <span
                  className={cn(
                    "relative h-5 w-9 shrink-0 rounded-full transition-colors",
                    settings.trackIncome !== false
                      ? "bg-success/40"
                      : "bg-zinc-700",
                  )}
                >
                  <span
                    className={cn(
                      "absolute top-0.5 h-4 w-4 rounded-full bg-zinc-50 transition-all",
                      settings.trackIncome !== false ? "left-4" : "left-0.5",
                    )}
                  />
                </span>
              </button>
              <p className="mt-1 px-1 text-xs font-bold tracking-normal text-zinc-600">
                When off, income entries are hidden and can&apos;t be added
              </p>
            </div>

            <div>
              <label
                htmlFor="expense-timezone"
                className="text-xs font-semibold tracking-normal text-zinc-600 block mb-2 px-1"
              >
                Timezone
              </label>
              <select
                id="expense-timezone"
                value={settings.timezone}
                onChange={(e) => handleUpdate({ timezone: e.target.value })}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl px-4 py-3 text-sm text-zinc-50 appearance-none focus:outline-none focus:border-zinc-600 transition-all cursor-pointer"
              >
                <option value="">System default ({systemTz})</option>
                {timeZones.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
              <p className="mt-1 px-1 text-xs font-bold tracking-normal text-zinc-600">
                Used for entry times and day/month grouping — currently{" "}
                {resolveTimeZone(settings)}
              </p>
            </div>

            <div>
              <span className="text-xs font-semibold tracking-normal text-zinc-600 block mb-2 px-1">
                Number Formatting
              </span>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: "western", label: "Western" },
                  { id: "indian", label: "Indian" },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() =>
                      handleUpdate({
                        numberFormat: f.id as "western" | "indian",
                      })
                    }
                    aria-pressed={settings.numberFormat === f.id}
                    className={cn(
                      "p-4 rounded-2xl border text-center transition-all",
                      settings.numberFormat === f.id
                        ? "bg-accent/10 border-accent text-accent"
                        : "bg-zinc-950 border-zinc-800 text-zinc-500 hover:border-zinc-700",
                    )}
                  >
                    <p className="text-xs font-semibold tracking-normal mb-1">
                      {f.label}
                    </p>
                    <p className="text-xs font-bold opacity-50 tracking-tighter">
                      {f.id === "indian" ? "1,00,000" : "100,000"}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </section>

          {saving && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-center gap-3 justify-center text-accent font-semibold text-xs tracking-normal"
            >
              <SettingsIcon
                className="w-3 h-3 animate-spin"
                aria-hidden="true"
              />{" "}
              Saving parameters...
            </motion.div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={!!pendingDeleteCategory}
        title={`Remove "${pendingDeleteCategory}"?`}
        message={
          pendingDeleteUsage > 0
            ? `${pendingDeleteUsage} existing entries use this category. They are NOT deleted — they will display as-is but no longer appear in pickers.`
            : "This category has no entries. It will be removed from pickers."
        }
        confirmLabel="Remove"
        onConfirm={() => void confirmDeleteCategory()}
        onCancel={() => setPendingDeleteCategory(null)}
      />
    </div>
  );
}

function SubcategoryEditor({
  category,
  onSet,
}: {
  category: CategoryConfig;
  onSet: (category: CategoryConfig, subs: string[]) => void;
}) {
  const [draft, setDraft] = useState("");
  const [expanded, setExpanded] = useState(false);

  const add = () => {
    const sub = draft.trim();
    if (
      sub &&
      !category.subcategories.some((s) => s.toLowerCase() === sub.toLowerCase())
    ) {
      onSet(category, [...category.subcategories, sub]);
    }
    setDraft("");
  };

  return (
    <div className="mt-2 pl-1">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="min-h-11 text-xs font-semibold tracking-normal text-zinc-400 hover:text-accent transition-colors lg:min-h-0 lg:text-zinc-600"
      >
        Subcategories ({category.subcategories.length}) {expanded ? "▾" : "▸"}
      </button>
      {expanded && (
        <div className="mt-2 space-y-2">
          {category.subcategories.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {category.subcategories.map((sub) => (
                <span
                  key={sub}
                  className="flex items-center gap-1 px-2 py-1 bg-zinc-900 border border-zinc-800 rounded-lg text-xs font-bold text-zinc-300"
                >
                  {sub}
                  <button
                    type="button"
                    aria-label={`Remove subcategory ${sub}`}
                    className="grid place-items-center max-lg:size-11"
                    onClick={() =>
                      onSet(
                        category,
                        category.subcategories.filter((s) => s !== sub),
                      )
                    }
                  >
                    <X
                      className="w-2.5 h-2.5 hover:text-danger"
                      aria-hidden="true"
                    />
                  </button>
                </span>
              ))}
            </div>
          )}
          <div className="flex gap-2">
            <label className="sr-only" htmlFor={`new-sub-${category.name}`}>
              New subcategory for {category.name}
            </label>
            <input
              id={`new-sub-${category.name}`}
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={80}
              onKeyDown={(e) =>
                e.key === "Enter" && (e.preventDefault(), add())
              }
              placeholder={`Add subcategory to ${category.name}...`}
              className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-50 focus:outline-none focus:border-accent"
            />
            <button
              type="button"
              onClick={add}
              className="px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl text-xs font-semibold tracking-normal transition-colors"
            >
              Add
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
