"use client";

import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  Pencil,
  Plus,
  TableProperties,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import Toast from "@/components/ui/Toast";
import DocPreview from "@/components/ui/DocPreview";
import { ContentListSkeleton, SkeletonBlock } from "@/components/ui/Skeletons";
import { useExpenseEntries } from "../hooks/useExpenseEntries";
import type {
  ExpenseEntryFilters,
  ExpenseSpaceDocument,
  ExpenseSpaceEntryDocument,
  ExpenseReceiptAttachment,
  ExpenseSpaceUpdateInput,
} from "../types";
import { EXPENSE_SPACE_PAGE_SIZE } from "../constants";
import { expenseSpacesApi } from "../api";
import BulkEditDialog from "./BulkEditDialog";
import ExpenseEntryForm from "./ExpenseEntryForm";
import ExpenseSpaceReportDialog from "./ExpenseSpaceReportDialog";
import { expenseDate, formatExpenseMoney } from "../format";
import LedgerItem from "./LedgerItem";
import LedgerFilters, { field } from "./LedgerFilters";

interface Props {
  onViewLedger?: () => void;
  spaceId: string;
  space: ExpenseSpaceDocument | null;
  onSpaceUpdated: (space: ExpenseSpaceDocument) => void;
  onLedgerChanged: () => Promise<void>;
}

const DEFAULT_FILTERS: ExpenseEntryFilters = {
  page: 1,
  pageSize: EXPENSE_SPACE_PAGE_SIZE,
  sort: "date-desc",
};

const RECENT_FILTERS = { ...DEFAULT_FILTERS, pageSize: 3 };

function getEntryReceipts(entry: ExpenseSpaceEntryDocument) {
  const receipts = [
    ...(entry.payload.receipts ?? []),
    ...(entry.payload.receipt ? [entry.payload.receipt] : []),
  ];
  const seen = new Set<string>();
  return receipts.filter((receipt) => {
    const key = `${receipt.filename}:${receipt.data}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export default function ExpenseEntryList({
  onViewLedger,
  spaceId,
  space,
  onSpaceUpdated,
  onLedgerChanged,
}: Props) {
  const [filters, setFilters] = useState<ExpenseEntryFilters>(DEFAULT_FILTERS);

  const [formOpen, setFormOpen] = useState(false);
  const [bulkSaved, setBulkSaved] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseSpaceEntryDocument | null>(
    null,
  );
  const [duplicateSource, setDuplicateSource] =
    useState<ExpenseSpaceEntryDocument | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [receiptViewer, setReceiptViewer] = useState<{
    receipts: ExpenseReceiptAttachment[];
    index: number;
  } | null>(null);
  const { data, loading, error, reload, create, update, remove } =
    useExpenseEntries(spaceId, onViewLedger ? RECENT_FILTERS : filters);

  // Fetch the first page alongside the space, but wait for its categories
  // and archive status before showing any ledger controls.
  if (!space) {
    return (
      <div className="space-y-4">
        <SkeletonBlock className="h-11 w-full rounded-xl" />
        <ContentListSkeleton length={onViewLedger ? 3 : 4} />
      </div>
    );
  }

  const activeFilterCount = [
    filters.search,
    filters.dateFrom,
    filters.dateTo,
    filters.categoryId,
    filters.subcategoryId,
    filters.paidTo,
    filters.paymentMethod,
  ].filter(Boolean).length;
  const selectedFilterCategory = space.payload.categories.find(
    (category) => category.id === filters.categoryId,
  );

  const updateFilter = (patch: Partial<ExpenseEntryFilters>) => {
    setFilters((current) => ({ ...current, ...patch, page: 1 }));
  };

  const deleteEntry = async (entry: ExpenseSpaceEntryDocument) => {
    if (!window.confirm("Delete this expense?")) return;
    setActionError(null);
    try {
      await remove(entry._id);
      await onLedgerChanged();
    } catch (cause) {
      setActionError(
        cause instanceof Error ? cause.message : "Unable to delete expense",
      );
    }
  };

  const duplicateEntry = (entry: ExpenseSpaceEntryDocument) => {
    setEditing(null);
    setDuplicateSource(entry);
    setFormOpen(true);
  };

  const openReceipts = (entry: ExpenseSpaceEntryDocument) => {
    const receipts = getEntryReceipts(entry);
    if (receipts.length > 0) setReceiptViewer({ receipts, index: 0 });
  };
  const viewedReceipt = receiptViewer?.receipts[receiptViewer.index];

  return (
    <div className={onViewLedger ? "space-y-1" : "space-y-4"}>
      <div className="flex flex-col gap-3 md:gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {!onViewLedger && (
            <div>
              <h3 className="text-lg font-semibold text-zinc-50">
                Expense ledger
              </h3>
              {loading ? (
                <div
                  role="status"
                  aria-label="Loading expense count"
                  aria-busy="true"
                  className="mt-1 motion-safe:animate-pulse"
                >
                  <SkeletonBlock className="h-5 w-36 rounded-md" />
                  <span className="sr-only">Loading expenses…</span>
                </div>
              ) : (
                <p className="mt-1 text-sm text-zinc-400">
                  {`${data.total} ${data.total === 1 ? "expense" : "expenses"} in this view`}
                </p>
              )}
            </div>
          )}
          <div className="flex flex-wrap gap-2 [&_button]:flex-1 [&_button]:whitespace-nowrap [&_button]:px-3 max-[360px]:[&_button]:px-2 [&_button]:text-sm [&_button]:normal-case [&_button]:tracking-normal sm:[&_button]:flex-auto">
            <Button
              type="button"
              variant="outline"
              onClick={() => setReportOpen(true)}
              className="h-11"
            >
              <Download aria-hidden="true" className="mr-2 h-4 w-4" />{" "}
              <span className="hidden sm:inline">Download report</span>
              <span className="sm:hidden">Report</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              aria-haspopup="dialog"
              onClick={() => {
                setBulkSaved(false);
                setBulkOpen(true);
              }}
              disabled={space.payload.status === "archived"}
              className="h-11"
            >
              <TableProperties aria-hidden="true" className="mr-2 h-4 w-4" />{" "}
              Bulk edit
            </Button>
            <Button
              type="button"
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
              disabled={space.payload.status === "archived"}
              className="h-11 bg-accent hover:bg-accent-hover"
            >
              <Plus aria-hidden="true" className="mr-2 h-4 w-4" /> Add expense
            </Button>
          </div>
        </div>

        {onViewLedger ? (
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold tracking-tight text-zinc-100">
              Recent expenses
            </h2>
            <button
              type="button"
              className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-accent"
              onClick={onViewLedger}
            >
              View all <ChevronRight size={16} />
            </button>
          </div>
        ) : (
          <LedgerFilters
            filters={filters}
            categories={space.payload.categories}
            update={updateFilter}
            reset={() => setFilters(DEFAULT_FILTERS)}
          >
            <label>
              Subcategory
              <select
                value={filters.subcategoryId ?? ""}
                disabled={!filters.categoryId}
                onChange={(event) =>
                  updateFilter({
                    subcategoryId: event.target.value || undefined,
                  })
                }
                className={field + " disabled:opacity-50"}
              >
                <option value="">All subcategories</option>
                {selectedFilterCategory?.subcategories.map((subcategory) => (
                  <option key={subcategory.id} value={subcategory.id}>
                    {subcategory.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-zinc-400">
              Paid to
              <select
                value={filters.paidTo ?? ""}
                onChange={(event) =>
                  updateFilter({ paidTo: event.target.value || undefined })
                }
                className={field}
              >
                <option value="">All payees</option>
                {data.facets.paid_to.map((payee) => (
                  <option key={payee}>{payee}</option>
                ))}
              </select>
            </label>
          </LedgerFilters>
        )}
      </div>

      {(error || actionError) && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-danger/30 bg-danger-muted/20 p-4 text-sm text-danger sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{actionError ?? error}</span>
          <Button
            type="button"
            variant="outline"
            onClick={() => void reload()}
            className="h-11"
          >
            Try again
          </Button>
        </div>
      )}

      {loading ? (
        <div role="status" aria-label="Loading expense ledger" aria-busy="true">
          <ContentListSkeleton length={4} />
        </div>
      ) : data.entries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-700 bg-zinc-900/25 px-5 py-12 text-center">
          <h3 className="text-lg font-semibold text-zinc-50">
            No expenses in this view
          </h3>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-zinc-400">
            {!onViewLedger && activeFilterCount > 0
              ? "Reset filters or try a broader date range."
              : "Add the first expense to start building this space’s ledger and analytics."}
          </p>
        </div>
      ) : onViewLedger ? (
        <ul className="divide-y divide-zinc-800 rounded-2xl border border-zinc-800 bg-zinc-900/50 px-4">
          {data.entries.slice(0, 3).map(({ _id, payload }) => (
            <li
              key={_id}
              className="flex items-center justify-between gap-3 py-3 text-sm"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold text-zinc-100">
                  {payload.description}
                </p>
                <p className="mt-1 truncate text-xs text-zinc-400">
                  {expenseDate(payload.date)} · {payload.paid_to}
                </p>
              </div>
              <span className="max-w-1/2 text-right font-semibold tabular-nums text-zinc-100 [overflow-wrap:anywhere]">
                {formatExpenseMoney(
                  payload.amount,
                  payload.currency,
                  space.payload.number_format,
                )}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="divide-y divide-zinc-800 rounded-2xl border border-zinc-800 bg-zinc-900/40">
          {data.entries.map((entry) => (
            <LedgerItem
              key={entry._id}
              entry={entry.payload}
              space={space.payload}
              actions={
                <>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Duplicate ${entry.payload.description}`}
                    disabled={space.payload.status === "archived"}
                    onClick={() => duplicateEntry(entry)}
                    className="h-11 w-11"
                  >
                    <Copy aria-hidden="true" className="h-4 w-4" />
                  </Button>
                  {getEntryReceipts(entry).length > 0 && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`View receipts for ${entry.payload.description}`}
                      onClick={() => openReceipts(entry)}
                      className="h-11 w-11"
                    >
                      <Eye aria-hidden="true" className="h-4 w-4" />
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Edit ${entry.payload.description}`}
                    disabled={space.payload.status === "archived"}
                    onClick={() => {
                      setEditing(entry);
                      setFormOpen(true);
                    }}
                    className="h-11 w-11"
                  >
                    <Pencil aria-hidden="true" className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Delete ${entry.payload.description}`}
                    disabled={space.payload.status === "archived"}
                    onClick={() => void deleteEntry(entry)}
                    className="h-11 w-11 text-danger hover:text-danger"
                  >
                    <Trash2 aria-hidden="true" className="h-4 w-4" />
                  </Button>
                </>
              }
            />
          ))}
        </div>
      )}

      {!onViewLedger && data.totalPages > 1 && (
        <nav
          aria-label="Expense pages"
          className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/40 p-3"
        >
          <Button
            type="button"
            variant="ghost"
            disabled={filters.page <= 1}
            onClick={() =>
              setFilters((current) => ({ ...current, page: current.page - 1 }))
            }
            className="h-11"
          >
            <ChevronLeft aria-hidden="true" className="h-4 w-4" />{" "}
            <span className="sr-only sm:not-sr-only">Previous</span>
          </Button>
          <span className="text-sm tabular-nums text-zinc-400">
            Page {data.page} of {data.totalPages}
          </span>
          <Button
            type="button"
            variant="ghost"
            disabled={filters.page >= data.totalPages}
            onClick={() =>
              setFilters((current) => ({ ...current, page: current.page + 1 }))
            }
            className="h-11"
          >
            <span className="sr-only sm:not-sr-only">Next</span>{" "}
            <ChevronRight aria-hidden="true" className="ml-2 h-4 w-4" />
          </Button>
        </nav>
      )}

      <Toast
        message="Expense changes saved"
        type="success"
        isVisible={bulkSaved}
        onClose={() => setBulkSaved(false)}
      />
      {bulkOpen && (
        <BulkEditDialog
          space={space}
          onClose={(saved) => {
            setBulkOpen(false);
            if (saved) {
              setBulkSaved(true);
              // A filtered last page may no longer exist after an edit.
              if (!onViewLedger && filters.page > 1 && activeFilterCount)
                updateFilter({});
              else void reload();
              void onLedgerChanged();
            }
          }}
        />
      )}
      <ExpenseEntryForm
        open={formOpen}
        space={space}
        entry={editing ?? duplicateSource}
        mode={editing ? "edit" : duplicateSource ? "duplicate" : "create"}
        payeeSuggestions={data.facets.paid_to}
        descriptionSuggestions={data.facets.descriptions}
        tagSuggestions={data.facets.tags}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
          setDuplicateSource(null);
        }}
        onSave={async (input) => {
          const result = editing
            ? await update(editing._id, input)
            : await create(input);
          await onLedgerChanged();
          return result;
        }}
        onSaveSpaceTaxonomy={async (input: ExpenseSpaceUpdateInput) => {
          const updated = await expenseSpacesApi.update(space._id, input);
          onSpaceUpdated(updated);
          return updated;
        }}
      />
      <ExpenseSpaceReportDialog
        open={reportOpen}
        space={space}
        onClose={() => setReportOpen(false)}
      />
      {receiptViewer && viewedReceipt && (
        <DocPreview
          src={`data:${viewedReceipt.content_type};base64,${viewedReceipt.data}`}
          contentType={viewedReceipt.content_type}
          filename={viewedReceipt.filename}
          size={viewedReceipt.size}
          navigation={
            receiptViewer.receipts.length > 1
              ? {
                  current: receiptViewer.index + 1,
                  total: receiptViewer.receipts.length,
                  itemLabel: "receipt",
                  onPrevious: () =>
                    setReceiptViewer((current) =>
                      current
                        ? { ...current, index: Math.max(0, current.index - 1) }
                        : null,
                    ),
                  onNext: () =>
                    setReceiptViewer((current) =>
                      current
                        ? {
                            ...current,
                            index: Math.min(
                              current.receipts.length - 1,
                              current.index + 1,
                            ),
                          }
                        : null,
                    ),
                }
              : undefined
          }
          onClose={() => setReceiptViewer(null)}
        />
      )}
    </div>
  );
}
