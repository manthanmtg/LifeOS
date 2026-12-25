"use client";

import { useId, useState, type ReactNode } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { EXPENSE_PAYMENT_METHODS } from "../constants";
import type { ExpenseEntryFilters, ExpenseSpaceCategory } from "../types";

export type LedgerQuery = Omit<ExpenseEntryFilters, "page" | "pageSize"> & {
  notesOnly?: boolean;
};

export const field =
  "h-11 min-w-0 w-full rounded-xl border border-zinc-800 bg-zinc-950/70 px-3 text-base text-zinc-100 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 sm:text-sm";
export default function LedgerFilters({
  filters,
  categories,
  update,
  reset,
  children,
}: {
  filters: LedgerQuery;
  categories: ExpenseSpaceCategory[];
  update: (patch: Partial<LedgerQuery>) => void;
  reset: () => void;
  children: ReactNode;
}) {
  const [draft, setDraft] = useState(filters.search ?? "");
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();
  const count = [
    filters.dateFrom,
    filters.dateTo,
    filters.paymentMethod,
    filters.subcategoryId,
    filters.paidTo,
    filters.notesOnly,
  ].filter(Boolean).length;
  const active = !!(
    count ||
    filters.categoryId ||
    filters.search ||
    filters.sort !== "date-desc"
  );
  return (
    <div className="@container">
      <div className="grid grid-cols-2 gap-2 @2xl:grid-cols-[minmax(12rem,1fr)_minmax(9rem,0.65fr)_minmax(9rem,0.6fr)_auto]">
        <form
          className="relative col-start-1 col-end-3 row-start-1 mr-14 @2xl:col-auto @2xl:mr-0"
          onSubmit={(event) => {
            event.preventDefault();
            update({ search: draft.trim() || undefined });
          }}
        >
          <input
            aria-label="Search expenses"
            type="search"
            maxLength={100}
            placeholder="Search expenses or notes"
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              if (!event.target.value && filters.search)
                update({ search: undefined });
            }}
            className={field + " pr-12"}
          />
          <button
            type="submit"
            aria-label="Search"
            className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-xl text-accent hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Search size={18} aria-hidden="true" />
          </button>
        </form>
        <select
          aria-label="Category"
          value={filters.categoryId ?? ""}
          className={field}
          onChange={(event) =>
            update({
              categoryId: event.target.value || undefined,
              subcategoryId: undefined,
            })
          }
        >
          <option value="">All categories</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Sort expenses"
          value={filters.sort}
          className={field}
          onChange={(event) =>
            update({ sort: event.target.value as LedgerQuery["sort"] })
          }
        >
          <option value="date-desc">Newest first</option>
          <option value="date-asc">Oldest first</option>
          <option value="amount-desc">Highest amount</option>
          <option value="amount-asc">Lowest amount</option>
          <option value="paid-to-asc">Paid to A–Z</option>
        </select>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={expanded ? panelId : undefined}
          onClick={() => setExpanded(!expanded)}
          className="relative col-start-2 row-start-1 flex size-11 items-center justify-center justify-self-end gap-2 rounded-xl @2xl:col-auto @2xl:row-auto @2xl:w-auto border border-zinc-800 px-3 text-sm font-medium text-zinc-200 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent aria-expanded:border-accent/60 aria-expanded:text-accent"
        >
          <SlidersHorizontal size={17} aria-hidden="true" />{" "}
          <span className="sr-only @2xl:not-sr-only">Filters</span>{" "}
          {count > 0 && (
            <span className="absolute -top-1 -right-1 rounded-full bg-accent px-1.5 text-xs text-zinc-950 @2xl:static">
              {count} <span className="sr-only">active</span>
            </span>
          )}
        </button>
        {active && (
          <button
            type="button"
            onClick={() => {
              setDraft("");
              reset();
            }}
            className="flex min-h-11 items-center justify-center gap-2 rounded-lg px-2 text-sm text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent col-span-full justify-self-end"
          >
            <X size={16} aria-hidden="true" />
            Reset filters
          </button>
        )}
      </div>
      {expanded && (
        <div
          id={panelId}
          className="mt-3 grid gap-3 text-xs font-medium text-zinc-300 @md:grid-cols-2 @3xl:grid-cols-3 [&_label]:grid [&_label]:min-w-0 [&_label]:gap-1.5"
        >
          <label>
            From date
            <input
              type="date"
              max={filters.dateTo}
              value={filters.dateFrom ?? ""}
              onChange={(event) => {
                if (event.target.validity.valid)
                  update({ dateFrom: event.target.value || undefined });
              }}
              className={field}
            />
          </label>
          <label>
            To date
            <input
              type="date"
              min={filters.dateFrom}
              value={filters.dateTo ?? ""}
              onChange={(event) => {
                if (event.target.validity.valid)
                  update({ dateTo: event.target.value || undefined });
              }}
              className={field}
            />
          </label>
          <label>
            Payment method
            <select
              className={field}
              value={filters.paymentMethod ?? ""}
              onChange={(event) =>
                update({
                  paymentMethod:
                    (event.target.value as LedgerQuery["paymentMethod"]) ||
                    undefined,
                })
              }
            >
              <option value="">All payment methods</option>
              {EXPENSE_PAYMENT_METHODS.map((method) => (
                <option key={method}>{method}</option>
              ))}
            </select>
          </label>
          {children}
        </div>
      )}
    </div>
  );
}
