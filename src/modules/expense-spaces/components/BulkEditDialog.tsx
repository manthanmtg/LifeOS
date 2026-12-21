"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown,
  ArrowUp,
  CalendarArrowDown,
  CalendarArrowUp,
  Check,
  Search,
  TableProperties,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useDialogAccessibility } from "@/components/ui/Dialog";
import { ContentListSkeleton } from "@/components/ui/Skeletons";
import { cn } from "@/lib/utils";
import { expenseSpacesApi } from "../api";
import {
  categoriesToSave,
  createRow,
  editRow,
  toUpdate,
  validateRow,
  type BulkRow,
  type Draft,
} from "../bulk-edit";
import { formatExpenseMoney } from "../format";
import type { ExpenseSpaceDocument } from "../types";
import BulkExpenseRow, { columns } from "./BulkExpenseRow";

interface Props {
  space: ExpenseSpaceDocument;
  onClose: (saved: boolean) => void;
}

export default function BulkEditDialog({ space, onClose }: Props) {
  const [rows, setRows] = useState<BulkRow[]>([]);
  const [descriptions, setDescriptions] = useState<string[]>([]);
  const [oldestFirst, setOldestFirst] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const [persisted, setPersisted] = useState(space);
  const [categories, setCategories] = useState(space.payload.categories);
  const [saveError, setSaveError] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState("");
  const [editedOnly, setEditedOnly] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [uploading, setUploading] = useState(0);
  const saved = useRef(false);
  const busy = progress !== null || uploading > 0;
  const changed = rows.filter((row) => row.original !== row.draft);
  const invalid = changed.filter(validateRow);
  const failures = changed.filter((row) => row.error);
  const { currency, number_format, name } = space.payload;
  const total = rows.reduce(
    (sum, { draft }) => sum + (Number(draft.amount) || 0),
    0,
  );
  const originalTotal = rows.reduce(
    (sum, row) => sum + row.entry.payload.amount,
    0,
  );
  const delta = Math.round((total - originalTotal) * 100) / 100;
  const query = search.trim().toLowerCase();
  const visible = (editedOnly ? changed : rows).filter(
    ({ original }) =>
      !query ||
      [
        original.description,
        original.paid_to,
        original.tags,
        original.reference,
        original.notes,
        original.date,
      ].some((value) => value.toLowerCase().includes(query)),
  );

  // Sort on request so a date field stays in place while it is being edited.
  function toggleDateOrder() {
    const direction = oldestFirst ? -1 : 1;
    setRows((current) =>
      [...current].sort(
        (a, b) =>
          direction *
          (a.draft.date.localeCompare(b.draft.date) || b.number - a.number),
      ),
    );
    setOldestFirst(!oldestFirst);
    if (list.current) list.current.scrollTop = 0;
  }

  const MobileSortIcon = oldestFirst ? CalendarArrowUp : CalendarArrowDown;
  const SortIcon = oldestFirst ? ArrowUp : ArrowDown;
  const sortLabel = `Sort by date, ${oldestFirst ? "newest" : "oldest"} first`;

  function close() {
    if (
      !busy &&
      (!changed.length || window.confirm("Discard unsaved changes?"))
    )
      onClose(saved.current);
  }
  const dialog = useDialogAccessibility({ isOpen: true, onClose: close });

  useEffect(() => {
    const controller = new AbortController();
    expenseSpacesApi
      .bulkEntries(space._id, controller.signal)
      .then((entries) => {
        if (controller.signal.aborted) return;
        setRows(entries.map(createRow));
        setDescriptions(entries.map((entry) => entry.payload.description));
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setLoadError(
            error instanceof Error ? error.message : "Unable to load expenses",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [space._id, attempt]);

  useEffect(() => {
    if (!changed.length && !busy) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changed.length, busy]);

  const edit = useCallback((id: string, update: (draft: Draft) => Draft) => {
    setSaveError("");
    setRows((current) =>
      current.map((row) => (row.entry._id === id ? editRow(row, update) : row)),
    );
  }, []);
  const addOption = useCallback((name: string, parentId?: string) => {
    const option = { id: crypto.randomUUID(), name, is_active: true };
    setCategories((current) =>
      parentId
        ? current.map((category) =>
            category.id === parentId
              ? {
                  ...category,
                  subcategories: [...category.subcategories, option],
                }
              : category,
          )
        : [...current, { ...option, subcategories: [] }],
    );
    return option.id;
  }, []);
  const trackUpload = useCallback(
    (active: boolean) => setUploading((count) => count + (active ? 1 : -1)),
    [],
  );

  async function save() {
    if (busy || invalid.length || !changed.length) return;
    setProgress(0);
    setSaveError("");
    const additions = categoriesToSave(
      persisted.payload.categories,
      categories,
      changed,
    );
    if (additions) {
      try {
        const { name, description, currency, number_format, budget, status } =
          persisted.payload;
        const updated = await expenseSpacesApi.update(space._id, {
          name,
          description,
          currency,
          number_format,
          budget,
          status,
          categories: additions,
          expected_updated_at: persisted.updated_at,
        });
        setPersisted(updated);
        saved.current = true;
      } catch (error) {
        setSaveError(
          error instanceof Error ? error.message : "Unable to save categories",
        );
        setProgress(null);
        return;
      }
    }
    const results = new Map<string, BulkRow>();
    let failed = false;
    // Limit concurrent uploads and keep successful rows out of retries.
    for (let start = 0; start < changed.length; start += 4) {
      await Promise.all(
        changed.slice(start, start + 4).map(async (row) => {
          try {
            const entry = await expenseSpacesApi.saveBulkEntry(
              space._id,
              row.entry._id,
              toUpdate(row),
            );
            results.set(row.entry._id, createRow(entry, row.number - 1));
            saved.current = true;
          } catch (cause) {
            failed = true;
            results.set(row.entry._id, {
              ...row,
              error:
                cause instanceof Error
                  ? cause.message
                  : "Unable to save expense",
            });
          }
          setProgress((count) => (count ?? 0) + 1);
        }),
      );
    }
    if (!failed) return onClose(true);
    setRows(rows.map((row) => results.get(row.entry._id) ?? row));
    setProgress(null);
    setSearch("");
    setEditedOnly(true);
  }

  return createPortal(
    <div
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-edit-title"
      tabIndex={-1}
      className="fixed inset-0 z-[120] flex h-dvh flex-col bg-zinc-950 pt-[env(safe-area-inset-top)] text-zinc-100"
    >
      <header className="flex items-center gap-3 border-b border-zinc-800 bg-zinc-900/50 px-4 py-3 sm:px-6 sm:py-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-accent/25 bg-accent/10 text-accent">
          <TableProperties size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="bulk-edit-title" className="text-xl font-bold tracking-tight">
            Bulk edit
          </h2>
          <p className="truncate text-sm text-zinc-400">
            {name} · {currency}
          </p>
        </div>
        {!loading && !loadError && (
          <div className="hidden text-right sm:block">
            <p className="text-xs text-zinc-400">
              Space total
              {!!delta && !invalid.length && (
                <span className="ml-2 font-medium text-accent">
                  {delta > 0 ? "+" : ""}
                  {formatExpenseMoney(delta, currency, number_format)}
                </span>
              )}
            </p>
            <p className="text-xl font-semibold tabular-nums">
              {formatExpenseMoney(total, currency, number_format)}
            </p>
          </div>
        )}
        <Button
          variant="ghost"
          size="icon"
          aria-label="Close bulk edit"
          disabled={busy}
          onClick={close}
        >
          <X size={20} />
        </Button>
      </header>
      {loading ? (
        <div
          role="status"
          aria-label="Loading all expenses"
          className="overflow-hidden p-4"
        >
          <ContentListSkeleton length={8} />
        </div>
      ) : loadError ? (
        <div role="alert" className="m-auto space-y-4 text-center">
          <p>{loadError}</p>
          <Button
            onClick={() => {
              setLoading(true);
              setLoadError("");
              setAttempt(attempt + 1);
            }}
          >
            Try again
          </Button>
        </div>
      ) : !rows.length ? (
        <p className="m-auto text-zinc-400">No expenses in this space yet.</p>
      ) : (
        <>
          <div className="flex items-center gap-2 px-3 py-3 sm:px-6">
            <label className="relative min-w-0 max-w-sm flex-1">
              <Search
                className="absolute top-3 left-3 text-zinc-400"
                size={16}
              />
              <input
                type="search"
                aria-label="Find an expense"
                placeholder="Find an expense"
                className="h-10 w-full rounded-xl border border-zinc-800 bg-zinc-900/50 pr-2 pl-9 outline-none focus:border-accent sm:text-sm"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <button
              type="button"
              aria-pressed={editedOnly}
              onClick={() => setEditedOnly(!editedOnly)}
              className="h-10 rounded-xl border border-zinc-800 px-3 text-sm font-medium text-zinc-300 hover:bg-zinc-900 aria-pressed:border-accent/40 aria-pressed:bg-accent/10 aria-pressed:text-accent"
            >
              Edited ({changed.length})
            </button>
            <span className="ml-auto hidden text-sm tabular-nums text-zinc-400 sm:block">
              {visible.length} of {rows.length}{" "}
              {rows.length === 1 ? "expense" : "expenses"}
            </span>
          </div>
          <div
            ref={list}
            className="min-h-0 flex-1 overflow-auto overscroll-contain scroll-pt-12 border-t border-zinc-800 sm:mx-5 sm:rounded-t-xl sm:border-x"
          >
            <div
              className={cn(
                columns,
                "sticky top-0 z-10 border-b border-zinc-800 bg-zinc-900 py-3 text-xs font-semibold text-zinc-300",
              )}
            >
              <span className="hidden text-center lg:block">#</span>
              <span className="pl-2">Description</span>
              <span className="pr-2 text-right">Amount</span>
              <button
                type="button"
                aria-label={sortLabel}
                title={sortLabel}
                disabled={busy}
                onClick={toggleDateOrder}
                className="-my-2 flex h-8 items-center justify-center gap-1 rounded-lg text-zinc-200 hover:bg-zinc-800 focus-visible:outline-accent max-lg:col-start-1 max-lg:row-start-1 lg:w-fit lg:px-2"
              >
                <span className="hidden lg:inline">Date</span>
                <MobileSortIcon
                  size={17}
                  className="text-accent lg:hidden"
                  aria-hidden="true"
                />
                <SortIcon
                  size={15}
                  className="hidden text-accent lg:block"
                  aria-hidden="true"
                />
              </button>
              {["Paid to", "Category", "Subcategory", "Payment"].map(
                (title) => (
                  <span className="hidden pl-2 lg:block" key={title}>
                    {title}
                  </span>
                ),
              )}
              <span className="text-center">More</span>
            </div>
            {!visible.length && (
              <p className="p-8 text-center text-sm text-zinc-400">
                {editedOnly && !changed.length
                  ? "No edits to review yet."
                  : "No matching expenses."}
              </p>
            )}
            <fieldset disabled={busy} inert={busy} className="min-w-0">
              {visible.map((row) => (
                <BulkExpenseRow
                  key={row.entry._id}
                  row={row}
                  descriptions={descriptions}
                  categories={categories}
                  onAddOption={addOption}
                  onEdit={edit}
                  onUploading={trackUpload}
                />
              ))}
            </fieldset>
          </div>
          <footer className="flex items-center justify-between gap-3 border-t border-zinc-800 bg-zinc-900/60 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
            <div role="status" className="text-sm text-zinc-300">
              {progress !== null ? (
                `Saving ${progress} of ${changed.length}…`
              ) : saveError ? (
                <span role="alert" className="text-danger">
                  {saveError}
                </span>
              ) : invalid.length || failures.length ? (
                <button
                  className="text-left text-danger underline"
                  onClick={() => {
                    setSearch("");
                    setEditedOnly(true);
                  }}
                >
                  {invalid.length
                    ? `Fix ${invalid.length} invalid ${invalid.length === 1 ? "row" : "rows"}`
                    : `${failures.length} unsaved · review edits`}
                </button>
              ) : changed.length ? (
                `${changed.length} edited · ${rows.length} total`
              ) : (
                <>
                  {rows.length} {rows.length === 1 ? "expense" : "expenses"}
                  <span className="hidden text-zinc-400 sm:inline">
                    {" "}
                    · Expand a row for more fields and receipts
                  </span>
                </>
              )}
            </div>
            <Button
              onClick={save}
              disabled={busy || !changed.length || !!invalid.length}
              className="h-11 shrink-0 gap-2 bg-accent text-sm normal-case tracking-normal hover:bg-accent-hover"
            >
              <Check size={17} />
              Save changes
            </Button>
          </footer>
        </>
      )}
    </div>,
    document.body,
  );
}
