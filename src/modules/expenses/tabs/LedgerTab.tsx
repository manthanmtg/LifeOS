"use client";
import CategoryMark from "../components/CategoryMark";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence } from "framer-motion";
import {
  Search,
  Pencil,
  ArrowDownLeft,
  ArrowUpRight,
  Ellipsis,
  Plus,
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
import ExpenseSheet from "../components/ExpenseSheet";
import { updateExpenseQuery } from "../lib/navigation";

interface LedgerTabProps {
  data: ExpenseDataApi;
  settings: ExpenseSettings;
}

const PAGE_SIZE = 50;
const sheetAction =
  "flex min-h-11 w-full items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-left text-sm font-medium transition-colors hover:border-accent/50";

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
  const [showNewEntry, setShowNewEntry] = useState(false);
  const [showCsvActions, setShowCsvActions] = useState(false);
  const [entryActions, setEntryActions] = useState<string | null>(null);
  const searchParams = useSearchParams();
  const requestedEntry = searchParams?.get("entry");
  const editingId =
    expenses.find(({ _id }) => _id === requestedEntry)?._id ?? null;
  const actionEntry = expenses.find(({ _id }) => _id === entryActions);
  const openedEntry = useRef<string | null>(null);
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

  const exportCsv = () =>
    downloadCsv(
      expensesToCsv(expenses),
      `finance_export_${new Date().toISOString().slice(0, 10)}.csv`,
    );

  const openEntry = (id: string) => {
    setEntryActions(null);
    openedEntry.current = id;
    updateExpenseQuery({ entry: id });
  };

  const closeEntry = () => {
    if (!editingId) {
      setShowNewEntry(false);
    } else if (openedEntry.current === editingId) {
      window.history.back();
    } else {
      updateExpenseQuery({ entry: null }, true);
    }
  };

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

  function renderFilters(mobile: boolean) {
    const id = (field: string) => `ledger-${mobile ? "mobile-" : ""}${field}`;
    const fieldLabel = mobile
      ? "mb-1 block text-xs font-medium text-zinc-300"
      : "sr-only";
    const fieldClass =
      "w-full min-w-0 rounded-xl border border-zinc-800 bg-zinc-950 px-2.5 py-2.5 text-zinc-200 focus:border-accent focus:outline-none max-lg:min-h-11 max-lg:text-base lg:text-xs";
    return (
      <>
        <div
          className={cn(
            "flex items-center justify-between",
            mobile && "justify-end",
          )}
        >
          <h3
            className={cn(
              "flex items-center gap-2 text-xs font-semibold tracking-normal text-zinc-400",
              mobile && "hidden",
            )}
          >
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
              onClick={() => {
                clearAll();
                setPage(1);
              }}
              className="min-h-11 px-2 text-xs font-bold text-zinc-400 transition-colors hover:text-danger lg:min-h-0 lg:px-0 lg:font-semibold tracking-normal"
            >
              Clear all
            </button>
          )}
        </div>

        <div
          className={cn(
            "grid grid-cols-2 gap-2 lg:grid-cols-3",
            trackIncome ? "xl:grid-cols-5" : "xl:grid-cols-4",
          )}
        >
          {trackIncome && (
            <SelectFilter
              mobile={mobile}
              id={id("type")}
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
            mobile={mobile}
            id={id("category")}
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
            mobile={mobile}
            id={id("subcategory")}
            label="Subcategory"
            value={filters.subcategory}
            onChange={(v) => setFilterAndResetPage("subcategory", v)}
            options={[
              ["all", "All subcats"],
              ...activeSubcategories.map((s) => [s, s] as [string, string]),
            ]}
          />
          <SelectFilter
            mobile={mobile}
            id={id("account")}
            label="Account"
            value={filters.account}
            onChange={(v) => setFilterAndResetPage("account", v)}
            options={[
              ["all", "All accounts"],
              ...ACCOUNTS.map((a) => [a, a] as [string, string]),
            ]}
          />
          <div className="col-span-2 grid grid-cols-2 gap-2 lg:col-span-1">
            <div className="min-w-0">
              <label className={fieldLabel} htmlFor={id("amount-min")}>
                Min amount
              </label>
              <input
                id={id("amount-min")}
                type="number"
                inputMode="decimal"
                min="0"
                value={filters.minAmount}
                onChange={(e) =>
                  setFilterAndResetPage("minAmount", e.target.value)
                }
                placeholder="Min"
                className={fieldClass}
              />
            </div>
            <div className="min-w-0">
              <label className={fieldLabel} htmlFor={id("amount-max")}>
                Max amount
              </label>
              <input
                id={id("amount-max")}
                type="number"
                inputMode="decimal"
                min="0"
                value={filters.maxAmount}
                onChange={(e) =>
                  setFilterAndResetPage("maxAmount", e.target.value)
                }
                placeholder="Max"
                className={fieldClass}
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 lg:flex lg:flex-wrap lg:items-center">
          <div className="min-w-0 lg:contents">
            <label
              className={cn(
                fieldLabel,
                "lg:not-sr-only lg:text-zinc-600 tracking-normal",
              )}
              htmlFor={id("date-from")}
            >
              From
            </label>
            <input
              id={id("date-from")}
              type="date"
              value={filters.dateFrom}
              onChange={(e) =>
                setFilterAndResetPage("dateFrom", e.target.value)
              }
              className={cn(fieldClass, "lg:w-auto lg:py-2")}
            />
          </div>
          <div className="min-w-0 lg:contents">
            <label
              className={cn(
                fieldLabel,
                "lg:not-sr-only lg:text-zinc-600 tracking-normal",
              )}
              htmlFor={id("date-to")}
            >
              To
            </label>
            <input
              id={id("date-to")}
              type="date"
              value={filters.dateTo}
              onChange={(e) => setFilterAndResetPage("dateTo", e.target.value)}
              className={cn(fieldClass, "lg:w-auto lg:py-2")}
            />
          </div>
        </div>

        {!mobile && filterChips.length > 0 && (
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
                className="flex items-center gap-1 px-2 py-1 bg-accent/10 border border-accent/20 text-accent rounded-lg text-xs font-semibold tracking-normal hover:bg-accent/20 transition-colors"
              >
                {chip.label}: {chip.value}
                <X className="w-2.5 h-2.5" aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="space-y-3 lg:space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-3">
        <div>
          <h2 className="font-semibold text-xl tracking-tight text-zinc-50 lg:text-2xl">
            <span className="lg:hidden">Transactions</span>
            <span className="hidden lg:inline">Transaction ledger</span>
          </h2>
          <p className="text-xs text-zinc-400 lg:mt-1 lg:text-sm">
            {filtered.length} entr{filtered.length === 1 ? "y" : "ies"}
          </p>
        </div>
        <div className="flex items-center gap-2 lg:hidden">
          <button
            type="button"
            onClick={() => setShowNewEntry(true)}
            className="flex min-h-11 items-center gap-1.5 rounded-xl bg-zinc-50 px-3 text-sm font-semibold text-zinc-950 hover:bg-zinc-200"
          >
            <Plus className="size-4" aria-hidden="true" />
            Add
          </button>
          <button
            type="button"
            aria-label="CSV actions"
            aria-haspopup="dialog"
            onClick={() => setShowCsvActions(true)}
            className="grid size-11 place-items-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
          >
            <Ellipsis className="size-5" aria-hidden="true" />
          </button>
        </div>
        <div className="hidden items-center gap-2 lg:flex">
          <button
            type="button"
            onClick={() => setShowNewEntry(true)}
            className="flex items-center gap-2 rounded-xl bg-zinc-50 text-zinc-950 px-4 py-2.5 text-sm font-semibold hover:bg-zinc-200"
          >
            <Plus size={16} aria-hidden />
            New entry
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="flex items-center gap-2 px-4 py-2.5 bg-zinc-950 border border-zinc-800 hover:border-zinc-600 text-zinc-400 hover:text-zinc-50 rounded-xl text-xs font-semibold tracking-normal transition-colors"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" /> Export
          </button>
          <button
            type="button"
            onClick={() => setShowImporter((v) => !v)}
            aria-expanded={showImporter}
            className="flex items-center gap-2 px-4 py-2.5 bg-zinc-950 border border-zinc-800 hover:border-accent text-zinc-200 rounded-xl text-xs font-semibold transition-colors"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" /> Import
          </button>
        </div>
      </div>

      <ExpenseSheet
        open={showCsvActions}
        title="CSV actions"
        onClose={() => setShowCsvActions(false)}
      >
        <div className="space-y-2">
          <button
            type="button"
            className={sheetAction}
            onClick={() => {
              exportCsv();
              setShowCsvActions(false);
            }}
          >
            <Download className="size-4 text-accent" aria-hidden="true" />{" "}
            Export CSV
          </button>
          <button
            type="button"
            className={sheetAction}
            onClick={() => {
              setShowCsvActions(false);
              setShowImporter(true);
            }}
          >
            <Upload className="size-4 text-accent" aria-hidden="true" /> Import
            CSV
          </button>
        </div>
      </ExpenseSheet>

      {/* Importer */}
      {showImporter && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold tracking-normal text-zinc-400">
              Import CSV
            </h3>
            <button
              type="button"
              onClick={() => setShowImporter(false)}
              aria-label="Close importer"
              className="grid size-11 place-items-center text-zinc-400 hover:text-zinc-200 lg:size-auto lg:p-1"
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
              className="min-h-11 lg:min-h-0 px-3 py-2 bg-zinc-950 border border-zinc-800 hover:border-zinc-600 rounded-xl text-xs font-bold text-zinc-400 hover:text-zinc-50 transition-colors"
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
            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-base lg:text-xs text-zinc-200 font-mono focus:outline-none focus:border-accent"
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
                className="flex min-h-11 items-center gap-2 px-4 py-2.5 bg-accent hover:bg-accent-hover text-zinc-50 rounded-xl text-xs font-semibold tracking-normal disabled:opacity-50 lg:min-h-0"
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
            placeholder="Search transactions…"
            className="min-h-11 w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-9 pr-3 py-2.5 text-base lg:text-sm text-zinc-200 focus:outline-none focus:border-accent"
          />
        </div>

        <button
          type="button"
          className={cn(
            "flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-sm font-medium lg:hidden",
            activeCount
              ? "border-accent/40 bg-accent/10 text-zinc-50"
              : "border-zinc-800 bg-zinc-900 text-zinc-200",
          )}
          aria-haspopup="dialog"
          aria-expanded={showFilters}
          onClick={() => setShowFilters(!showFilters)}
        >
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          Filters {activeCount > 0 && `(${activeCount})`}
        </button>
      </div>

      <div className="hidden space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/70 p-3 lg:block">
        {renderFilters(false)}
      </div>

      <ExpenseSheet
        open={showFilters}
        title="Filter transactions"
        onClose={() => setShowFilters(false)}
      >
        <div className="space-y-3">{renderFilters(true)}</div>
        <button
          type="button"
          onClick={() => setShowFilters(false)}
          className="mt-4 min-h-11 w-full rounded-xl bg-zinc-50 px-3 text-sm font-semibold text-zinc-950 hover:bg-zinc-200"
        >
          Show {filtered.length} {filtered.length === 1 ? "entry" : "entries"}
        </button>
      </ExpenseSheet>

      {/* Table */}
      <div className="relative min-w-0 lg:overflow-hidden lg:rounded-2xl lg:border lg:border-zinc-800 lg:bg-zinc-900">
        {loading && expenses.length === 0 ? (
          <FinanceListSkeleton length={6} />
        ) : paged.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 p-6 text-center lg:rounded-none lg:border-0 lg:p-12">
            <p className="text-sm font-bold text-zinc-500">
              No entries match these filters
            </p>
            <p className="text-xs text-zinc-600 mt-1">
              Adjust or clear the filters above.
            </p>
          </div>
        ) : (
          <ul className="space-y-2 lg:space-y-0 lg:divide-y lg:divide-zinc-800/40">
            {paged.map((e) => {
              const isIncome = (e.payload.type || "expense") === "income";
              const colorClass = getCategoryColor(
                e.payload.category,
                categoryNames(settings),
              );
              const date = new Date(e.payload.date);
              const amount = formatExpenseAmount(
                e.payload.amount,
                e.payload.currency || "USD",
                settings.numberFormat,
              );
              return (
                <li key={e._id}>
                  <div className="flex items-center rounded-2xl border border-zinc-800 bg-zinc-900/60 pr-1 lg:hidden">
                    <button
                      type="button"
                      onClick={() => openEntry(e._id)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 rounded-2xl py-2.5 pl-3 pr-1.5 text-left transition-colors active:bg-zinc-800/70 focus-visible:outline-accent"
                    >
                      <span
                        className={cn(
                          "grid size-9 shrink-0 place-items-center rounded-xl",
                          isIncome
                            ? "bg-success/10 text-success"
                            : "bg-zinc-800 text-zinc-300",
                        )}
                      >
                        {isIncome ? (
                          <ArrowDownLeft
                            className="size-4"
                            aria-hidden="true"
                          />
                        ) : (
                          <ArrowUpRight className="size-4" aria-hidden="true" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-zinc-100">
                          {e.payload.description}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-zinc-400">
                          {e.payload.category} · {e.payload.account || "UPI"}
                          {e.payload.recurring_source_id ? " · Scheduled" : ""}
                        </span>
                      </span>
                      <span className="max-w-[45%] shrink-0 text-right">
                        <span className="block text-sm font-semibold text-zinc-50 tabular-nums [overflow-wrap:anywhere]">
                          {isIncome ? "+" : "−"}
                          {amount}
                        </span>
                        <span className="mt-0.5 block text-xs text-zinc-400">
                          {date.toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                            timeZone,
                          })}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Actions for ${e.payload.description}`}
                      aria-haspopup="dialog"
                      onClick={() => setEntryActions(e._id)}
                      className="grid size-11 shrink-0 place-items-center rounded-xl text-zinc-400 hover:bg-zinc-800 focus-visible:outline-accent"
                    >
                      <Ellipsis className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="group hidden items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-zinc-800/30 lg:flex">
                    <button
                      type="button"
                      onClick={() => openEntry(e._id)}
                      className="flex min-h-11 min-w-0 flex-1 flex-col-reverse items-start justify-center gap-0.5 text-left focus:outline-none focus-visible:underline sm:flex-row sm:items-center sm:justify-start sm:gap-4"
                    >
                      <span className="shrink-0 text-xs tabular-nums text-zinc-400 sm:w-20">
                        {date.toLocaleDateString(undefined, { timeZone })}
                      </span>
                      <CategoryMark
                        name={e.payload.category}
                        income={isIncome}
                      />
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
                        {amount}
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
            className="mt-2 min-h-11 w-full rounded-xl border border-zinc-800 bg-zinc-900 text-sm font-semibold text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-accent lg:mt-0 lg:rounded-none lg:border-x-0 lg:border-b-0 lg:bg-zinc-950/40 lg:py-4 lg:text-xs lg:font-semibold tracking-normal lg:text-zinc-500"
          >
            Load more ({filtered.length - paged.length} remaining)
          </button>
        )}
      </div>

      <ExpenseSheet
        open={!!actionEntry}
        title={actionEntry?.payload.description || "Entry actions"}
        onClose={() => setEntryActions(null)}
      >
        {actionEntry && (
          <div className="space-y-2">
            <button
              type="button"
              className={sheetAction}
              onClick={() => openEntry(actionEntry._id)}
            >
              <Pencil className="size-4 text-accent" aria-hidden="true" /> Edit
              entry
            </button>
            <button
              type="button"
              className={cn(sheetAction, "text-danger")}
              onClick={() => {
                setEntryActions(null);
                setPendingDelete(actionEntry._id);
              }}
            >
              <Trash2 className="size-4" aria-hidden="true" /> Delete entry
            </button>
          </div>
        )}
      </ExpenseSheet>

      <AnimatePresence>
        {(showNewEntry || editingId) && (
          <ExpenseForm
            expenses={expenses}
            settings={settings}
            editingId={editingId}
            onClose={closeEntry}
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
  mobile,
  label,
  value,
  onChange,
  options,
}: {
  id: string;
  mobile: boolean;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: [string, string][];
}) {
  return (
    <div className="min-w-0">
      <label
        className={
          mobile ? "mb-1 block text-xs font-medium text-zinc-300" : "sr-only"
        }
        htmlFor={id}
      >
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full min-w-0 cursor-pointer rounded-xl border border-zinc-800 bg-zinc-950 px-2.5 py-2.5 text-base text-zinc-200 focus:border-accent focus:outline-none max-lg:min-h-11 lg:appearance-none lg:text-xs"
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
