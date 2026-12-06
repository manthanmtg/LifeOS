"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import {
  Search,
  Trash2,
  Download,
  Upload,
  SlidersHorizontal,
  X,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { FinanceListSkeleton } from "@/components/ui/Skeletons";
import {
  ExpenseSettings,
  ExpenseDataApi,
  categoryNames,
  subcategoriesFor,
} from "../components/types";
import {
  useExpenseFilters,
  EMPTY_FILTERS,
  type ExpenseFilterState,
} from "../hooks/useExpenseFilters";
import {
  expensesToCsv,
  parseExpensesCsv,
  downloadCsv,
  type ParsedExpenseRow,
} from "../lib/csv";
import { formatExpenseAmount, getCategoryColor, ACCOUNTS } from "../lib/format";
import {
  canonicalExpenseCategory,
  canonicalExpenseSubcategory,
} from "../lib/settings-migration";
import { resolveTimeZone } from "../lib/timezone";
import ExpenseForm from "../components/ExpenseForm";
import ConfirmDialog from "../components/ConfirmDialog";

interface LedgerTabProps {
  data: ExpenseDataApi;
  settings: ExpenseSettings;
}

const PAGE_SIZE = 50;

/**
 * Full transaction ledger: combinable filters, complete paginated list,
 * CSV import/export, inline edit/delete.
 */
export default function LedgerTab({ data, settings }: LedgerTabProps) {
  const {
    expenses,
    loading,
    refetch,
    createExpense,
    updateExpense,
    deleteExpense,
  } = data;

  const trackIncome = settings.trackIncome !== false;
  const timeZone = resolveTimeZone(settings);
  const { filters, setFilter, clearAll, activeCount, filtered } =
    useExpenseFilters(expenses, {}, settings.categories);

  // Income entries no longer exist in the list when tracking is disabled —
  // drop a stale "type: income" filter so the ledger can't stay empty.
  useEffect(() => {
    if (!trackIncome && filters.type !== "all") setFilter("type", "all");
  }, [trackIncome, filters.type, setFilter]);
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage] = useState(1);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showImporter, setShowImporter] = useState(false);
  const [importText, setImportText] = useState("");
  const [importResult, setImportResult] = useState<{
    parsed: {
      valid: ParsedExpenseRow[];
      invalid: { rowNumber: number; errors: string[] }[];
    };
  } | null>(null);
  const [importing, setImporting] = useState(false);
  const [importDone, setImportDone] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const paged = useMemo(
    () => filtered.slice(0, page * PAGE_SIZE),
    [filtered, page],
  );

  const filterCategories = useMemo(() => {
    const configured = categoryNames(settings);
    const seen = new Set(configured.map((c) => c.toLowerCase()));
    const extra: string[] = [];
    for (const e of expenses) {
      const cat = canonicalExpenseCategory(
        e.payload.category,
        settings.categories,
      );
      if (cat && !seen.has(cat.toLowerCase())) {
        seen.add(cat.toLowerCase());
        extra.push(cat);
      }
    }
    extra.sort((a, b) => a.localeCompare(b));
    return [...configured, ...extra];
  }, [expenses, settings]);

  const activeSubcategories = useMemo(() => {
    if (filters.category === "all") return [];
    const targetKey = filters.category.toLowerCase();
    const configured = subcategoriesFor(settings, filters.category);
    const seen = new Set(configured.map((s) => s.toLowerCase()));
    const extra: string[] = [];
    for (const e of expenses) {
      const entryCat = canonicalExpenseCategory(
        e.payload.category,
        settings.categories,
      );
      if (entryCat.toLowerCase() !== targetKey) continue;
      const sub = canonicalExpenseSubcategory(
        e.payload.category,
        e.payload.subcategory,
        settings.categories,
      );
      if (sub && !seen.has(sub.toLowerCase())) {
        seen.add(sub.toLowerCase());
        extra.push(sub);
      }
    }
    extra.sort((a, b) => a.localeCompare(b));
    return [...configured, ...extra];
  }, [expenses, filters.category, settings]);

  const handleDelete = async () => {
    if (!pendingDelete) return;
    setIsDeleting(true);
    await deleteExpense(pendingDelete);
    setIsDeleting(false);
    setPendingDelete(null);
  };

  const setFilterAndResetPage = useCallback(
    <K extends keyof ExpenseFilterState>(
      key: K,
      value: ExpenseFilterState[K],
    ) => {
      setFilter(key, value);
      setPage(1);
    },
    [setFilter, setPage],
  );

  const handlePreviewImport = (text: string) => {
    setImportText(text);
    setImportDone(null);
    setImportResult(
      text.trim() ? { parsed: parseExpensesCsv(text, settings) } : null,
    );
  };

  const runImport = async () => {
    if (!importResult || importing) return;
    setImporting(true);
    let ok = 0;
    let failed = 0;
    for (const row of importResult.parsed.valid) {
      // Batch mode: one refetch after the loop instead of one per row.
      const created = await createExpense(row, { refetch: false });
      if (created) ok += 1;
      else failed += 1;
    }
    await refetch();
    setImporting(false);
    setImportDone(
      failed === 0
        ? `Imported ${ok} entr${ok === 1 ? "y" : "ies"}.`
        : `Imported ${ok}, failed ${failed}.`,
    );
    setImportResult(null);
    setImportText("");
  };

  const filterChips: {
    key: keyof typeof EMPTY_FILTERS;
    label: string;
    value: string;
  }[] = [];
  if (filters.search)
    filterChips.push({ key: "search", label: "Search", value: filters.search });
  if (filters.type !== "all")
    filterChips.push({ key: "type", label: "Type", value: filters.type });
  if (filters.category !== "all")
    filterChips.push({
      key: "category",
      label: "Category",
      value: filters.category,
    });
  if (filters.subcategory !== "all")
    filterChips.push({
      key: "subcategory",
      label: "Subcat",
      value: filters.subcategory,
    });
  if (filters.account !== "all")
    filterChips.push({
      key: "account",
      label: "Account",
      value: filters.account,
    });
  if (filters.dateFrom || filters.dateTo)
    filterChips.push({
      key: "dateFrom",
      label: "Dates",
      value: `${filters.dateFrom || "…"} → ${filters.dateTo || "…"}`,
    });
  if (filters.minAmount || filters.maxAmount)
    filterChips.push({
      key: "minAmount",
      label: "Amount",
      value: `${filters.minAmount || "0"} – ${filters.maxAmount || "∞"}`,
    });

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-3xl text-zinc-50 tracking-tight">
            Transaction ledger
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            {filtered.length} entr{filtered.length === 1 ? "y" : "ies"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                expensesToCsv(expenses),
                `finance_export_${new Date().toISOString().slice(0, 10)}.csv`,
              )
            }
            className="flex items-center gap-2 px-4 py-2.5 bg-zinc-950 border border-zinc-800 hover:border-zinc-600 text-zinc-400 hover:text-zinc-50 rounded-xl text-xs font-black uppercase tracking-widest transition-colors"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" /> Export
          </button>
          <button
            type="button"
            onClick={() => setShowImporter((v) => !v)}
            aria-expanded={showImporter}
            className="flex items-center gap-2 px-4 py-2.5 bg-accent hover:bg-accent-hover text-zinc-50 rounded-xl text-xs font-black uppercase tracking-widest transition-colors"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" /> Import
          </button>
        </div>
      </div>

      {/* Importer */}
      {showImporter && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-widest text-zinc-400">
              Import CSV
            </h3>
            <button
              type="button"
              onClick={() => setShowImporter(false)}
              aria-label="Close importer"
              className="p-1 text-zinc-600 hover:text-zinc-300"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <p className="text-xs text-zinc-500">
            Columns: Date, Amount, Description (required) · Type, Currency,
            Category, Subcategory, Account, Tags, Merchant, Receipt URL
            (optional). Exports from this module import as-is.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-2 bg-zinc-950 border border-zinc-800 hover:border-zinc-600 rounded-xl text-xs font-bold text-zinc-400 hover:text-zinc-50 transition-colors"
            >
              Choose file…
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file) handlePreviewImport(await file.text());
                e.target.value = "";
              }}
            />
          </div>
          <label className="sr-only" htmlFor="csv-paste">
            Paste CSV
          </label>
          <textarea
            id="csv-paste"
            value={importText}
            onChange={(e) => handlePreviewImport(e.target.value)}
            rows={4}
            placeholder="…or paste CSV here"
            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-zinc-200 font-mono focus:outline-none focus:border-accent"
          />
          {importResult && (
            <div className="space-y-2">
              <p className="text-xs font-bold">
                <span className="text-success">
                  {importResult.parsed.valid.length} valid
                </span>
                {importResult.parsed.invalid.length > 0 && (
                  <span className="text-danger">
                    {" "}
                    · {importResult.parsed.invalid.length} invalid
                  </span>
                )}
              </p>
              {importResult.parsed.invalid.slice(0, 5).map((row) => (
                <p key={row.rowNumber} className="text-xs text-danger">
                  Row {row.rowNumber}: {row.errors.join(", ")}
                </p>
              ))}
              <button
                type="button"
                onClick={() => void runImport()}
                disabled={importing || importResult.parsed.valid.length === 0}
                className="flex items-center gap-2 px-4 py-2.5 bg-accent hover:bg-accent-hover text-zinc-50 rounded-xl text-xs font-black uppercase tracking-widest disabled:opacity-50"
              >
                {importing ? (
                  <Loader2
                    className="w-3.5 h-3.5 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                Import {importResult.parsed.valid.length} entries
              </button>
            </div>
          )}
          {importDone && (
            <p role="status" className="text-xs font-bold text-success">
              {importDone}
            </p>
          )}
        </div>
      )}

      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-600"
            aria-hidden="true"
          />
          <label className="sr-only" htmlFor="ledger-search">
            Search
          </label>
          <input
            id="ledger-search"
            type="text"
            value={filters.search}
            onChange={(e) => setFilterAndResetPage("search", e.target.value)}
            placeholder="Search all fields…"
            className="min-h-11 w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-9 pr-3 py-2.5 text-base md:text-sm text-zinc-200 focus:outline-none focus:border-accent"
          />
        </div>

        <button
          type="button"
          className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-zinc-800 px-3 text-sm text-zinc-200 md:hidden"
          aria-controls="ledger-advanced-filters"
          aria-expanded={showFilters}
          onClick={() => setShowFilters(!showFilters)}
        >
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          Filters {activeCount > 0 && `(${activeCount})`}
        </button>
      </div>

      {/* Filter stack */}
      <div
        id="ledger-advanced-filters"
        className={cn(
          "space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/70 p-3 md:block",
          showFilters ? "block" : "hidden",
        )}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-black uppercase tracking-widest text-zinc-400 flex items-center gap-2">
            <SlidersHorizontal
              className="w-3.5 h-3.5 text-accent"
              aria-hidden="true"
            />{" "}
            Filters
            {activeCount > 0 && (
              <span className="px-1.5 py-0.5 bg-accent/15 text-accent rounded-md text-xs">
                {activeCount}
              </span>
            )}
          </h3>
          {activeCount > 0 && (
            <button
              type="button"
              onClick={clearAll}
              className="text-xs font-black uppercase tracking-widest text-zinc-500 hover:text-danger transition-colors"
            >
              Clear all
            </button>
          )}
        </div>

        <div
          className={cn(
            "grid grid-cols-2 gap-2 md:grid-cols-3",
            trackIncome ? "xl:grid-cols-5" : "xl:grid-cols-4",
          )}
        >
          {trackIncome && (
            <SelectFilter
              id="ledger-type"
              label="Type"
              value={filters.type}
              onChange={(v) =>
                setFilterAndResetPage("type", v as ExpenseFilterState["type"])
              }
              options={[
                ["all", "All types"],
                ["expense", "Expense"],
                ["income", "Income"],
              ]}
            />
          )}
          <SelectFilter
            id="ledger-category"
            label="Category"
            value={filters.category}
            onChange={(v) => {
              setFilterAndResetPage("category", v);
              setFilterAndResetPage("subcategory", "all");
            }}
            options={[
              ["all", "All categories"],
              ...filterCategories.map((c) => [c, c] as [string, string]),
            ]}
          />
          <SelectFilter
            id="ledger-subcategory"
            label="Subcategory"
            value={filters.subcategory}
            onChange={(v) => setFilterAndResetPage("subcategory", v)}
            options={[
              ["all", "All subcats"],
              ...activeSubcategories.map((s) => [s, s] as [string, string]),
            ]}
          />
          <SelectFilter
            id="ledger-account"
            label="Account"
            value={filters.account}
            onChange={(v) => setFilterAndResetPage("account", v)}
            options={[
              ["all", "All accounts"],
              ...ACCOUNTS.map((a) => [a, a] as [string, string]),
            ]}
          />
          <div className="grid grid-cols-2 gap-2">
            <label className="sr-only" htmlFor="ledger-amount-min">
              Min amount
            </label>
            <input
              id="ledger-amount-min"
              type="number"
              min="0"
              value={filters.minAmount}
              onChange={(e) =>
                setFilterAndResetPage("minAmount", e.target.value)
              }
              placeholder="Min"
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-2.5 py-2.5 text-xs text-zinc-200 focus:outline-none focus:border-accent"
            />
            <label className="sr-only" htmlFor="ledger-amount-max">
              Max amount
            </label>
            <input
              id="ledger-amount-max"
              type="number"
              min="0"
              value={filters.maxAmount}
              onChange={(e) =>
                setFilterAndResetPage("maxAmount", e.target.value)
              }
              placeholder="Max"
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-2.5 py-2.5 text-xs text-zinc-200 focus:outline-none focus:border-accent"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label
            className="text-xs font-black uppercase tracking-widest text-zinc-600"
            htmlFor="ledger-date-from"
          >
            From
          </label>
          <input
            id="ledger-date-from"
            type="date"
            value={filters.dateFrom}
            onChange={(e) => setFilterAndResetPage("dateFrom", e.target.value)}
            className="bg-zinc-950 border border-zinc-800 rounded-xl px-2.5 py-2 text-xs text-zinc-200 focus:outline-none focus:border-accent"
          />
          <label
            className="text-xs font-black uppercase tracking-widest text-zinc-600"
            htmlFor="ledger-date-to"
          >
            To
          </label>
          <input
            id="ledger-date-to"
            type="date"
            value={filters.dateTo}
            onChange={(e) => setFilterAndResetPage("dateTo", e.target.value)}
            className="bg-zinc-950 border border-zinc-800 rounded-xl px-2.5 py-2 text-xs text-zinc-200 focus:outline-none focus:border-accent"
          />
        </div>

        {filterChips.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {filterChips.map((chip, i) => (
              <button
                key={`${chip.key}-${i}`}
                type="button"
                onClick={() => {
                  if (chip.label === "Dates") {
                    setFilter("dateFrom", "");
                    setFilter("dateTo", "");
                  } else if (chip.label === "Amount") {
                    setFilter("minAmount", "");
                    setFilter("maxAmount", "");
                  } else {
                    setFilter(chip.key, EMPTY_FILTERS[chip.key]);
                  }
                  setPage(1);
                }}
                className="flex items-center gap-1 px-2 py-1 bg-accent/10 border border-accent/20 text-accent rounded-lg text-xs font-black uppercase tracking-widest hover:bg-accent/20 transition-colors"
              >
                {chip.label}: {chip.value}
                <X className="w-2.5 h-2.5" aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Table */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden relative">
        {loading && expenses.length === 0 ? (
          <FinanceListSkeleton length={6} />
        ) : paged.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-bold text-zinc-500">
              No entries match these filters
            </p>
            <p className="text-xs text-zinc-600 mt-1">
              Adjust or clear the filters above.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-zinc-800/40">
            {paged.map((e) => {
              const isIncome = (e.payload.type || "expense") === "income";
              const colorClass = getCategoryColor(
                e.payload.category,
                categoryNames(settings),
              );
              return (
                <li
                  key={e._id}
                  className="group flex items-center justify-between gap-2 px-3 py-2 sm:gap-3 sm:px-4 sm:py-3 hover:bg-zinc-800/30 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(e._id);
                      setShowForm(true);
                    }}
                    className="flex min-h-11 min-w-0 flex-1 flex-col-reverse items-start justify-center gap-0.5 text-left focus:outline-none focus-visible:underline sm:flex-row sm:items-center sm:justify-start sm:gap-4"
                  >
                    <span className="shrink-0 text-xs tabular-nums text-zinc-400 sm:w-20">
                      {new Date(e.payload.date).toLocaleDateString(undefined, {
                        timeZone,
                      })}
                    </span>
                    <div className="w-full min-w-0">
                      <p className="text-sm font-bold text-zinc-100 group-hover:text-accent truncate">
                        {e.payload.description}
                        {e.payload.recurring_source_id && (
                          <span className="ml-2 text-xs font-medium text-accent">
                            Scheduled
                          </span>
                        )}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs">
                        <span
                          className={cn(
                            "sm:rounded sm:border sm:px-1.5 sm:py-0.5 font-medium",
                            colorClass,
                          )}
                        >
                          {e.payload.category}
                        </span>
                        {e.payload.subcategory && (
                          <span className="text-xs text-zinc-400">
                            {e.payload.subcategory}
                          </span>
                        )}
                        <span className="text-xs text-zinc-400">
                          {e.payload.account || "UPI"}
                        </span>
                      </div>
                    </div>
                  </button>
                  <div className="flex shrink-0 items-center gap-1 sm:gap-3">
                    <span
                      className={cn(
                        "text-sm font-semibold tabular-nums",
                        isIncome ? "text-success" : "text-zinc-50",
                      )}
                    >
                      {isIncome ? "+" : ""}
                      {formatExpenseAmount(
                        e.payload.amount,
                        e.payload.currency || "USD",
                        settings.numberFormat,
                      )}
                    </span>
                    <button
                      type="button"
                      aria-label={`Delete ${e.payload.description}`}
                      onClick={() => setPendingDelete(e._id)}
                      className="grid size-11 place-items-center rounded-xl text-zinc-400 hover:bg-danger/10 hover:text-danger focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {filtered.length > paged.length && (
          <button
            type="button"
            onClick={() => setPage((p) => p + 1)}
            className="w-full py-4 bg-zinc-950/40 hover:bg-zinc-800 text-zinc-500 hover:text-accent text-xs font-black uppercase tracking-[0.3em] transition-all border-t border-zinc-800/50"
          >
            Load more ({filtered.length - paged.length} remaining)
          </button>
        )}
      </div>

      <AnimatePresence>
        {showForm && (
          <ExpenseForm
            expenses={expenses}
            settings={settings}
            editingId={editingId}
            onClose={() => {
              setShowForm(false);
              setEditingId(null);
            }}
            onSave={async (input) => {
              if (editingId) return updateExpense(editingId, input);
              return !!(await createExpense(input));
            }}
          />
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={!!pendingDelete}
        title="Delete entry?"
        message="This permanently removes the transaction from your ledger."
        confirmLabel={isDeleting ? "Deleting…" : "Delete"}
        onConfirm={() => void handleDelete()}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}

function SelectFilter({
  id,
  label,
  value,
  onChange,
  options,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: [string, string][];
}) {
  return (
    <div>
      <label className="sr-only" htmlFor={id}>
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-2.5 py-2.5 text-xs text-zinc-200 focus:outline-none focus:border-accent appearance-none cursor-pointer"
      >
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </div>
  );
}
