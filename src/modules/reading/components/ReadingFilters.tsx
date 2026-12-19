"use client";

import { createPortal } from "react-dom";
import { useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import Dialog from "@/components/ui/Dialog";
import { cn } from "@/lib/utils";
import { initialFilters, sortLabels, type Filters } from "../queue";

interface ReadingFiltersProps {
  filters: Filters;
  onChange: (filters: Filters) => void;
  counts: Record<"read" | "unread" | "all", number>;
  allTypes: string[];
  allUniqueTags: string[];
}

export function ReadingFilters({
  filters,
  onChange,
  counts,
  allTypes,
  allUniqueTags,
}: ReadingFiltersProps) {
  const [open, setOpen] = useState(false);
  const update = (value: Partial<Filters>) =>
    onChange({ ...filters, ...value });
  const selectors = [
    {
      key: "type",
      label: "Content type",
      empty: "All types",
      values: allTypes,
    },
    {
      key: "priority",
      label: "Priority",
      empty: "All priorities",
      values: ["high", "medium", "low"],
    },
    {
      key: "tag",
      label: "Tag (" + allUniqueTags.length + ")",
      empty: "All tags",
      values: allUniqueTags,
    },
  ] as const;
  const active = selectors.filter((s) => filters[s.key]);
  const sorted = filters.sort !== "priority";
  function clear() {
    onChange({
      ...initialFilters,
      status: filters.status,
      query: filters.query,
    });
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm">
        <div
          className="flex items-center gap-5"
          role="group"
          aria-label="Filter by read status"
        >
          {(["unread", "read", "all"] as const).map((status) => (
            <button
              key={status}
              type="button"
              aria-pressed={filters.status === status}
              onClick={() => update({ status })}
              className={cn(
                "inline-flex min-h-11 items-center gap-1.5 border-b-2 font-medium transition-colors",
                filters.status === status
                  ? "border-accent text-zinc-50"
                  : "border-transparent text-zinc-400 hover:text-zinc-100",
              )}
            >
              {status === "unread"
                ? "Unread"
                : status === "read"
                  ? "Read"
                  : "All"}{" "}
              <span className="text-xs tabular-nums text-zinc-400">
                {counts[status]}
              </span>
            </button>
          ))}
        </div>
        <div className="flex w-full min-w-0 items-center gap-2 @min-[38rem]:w-auto">
          <div className="relative min-w-0 flex-1">
            <Search className="absolute left-3 top-3.5 size-4 text-zinc-400" />
            <input
              value={filters.query}
              onChange={(e) => update({ query: e.target.value })}
              aria-label="Search reading queue"
              placeholder="Search queue"
              className="h-11 w-full rounded-xl border border-zinc-800 bg-zinc-950/70 pl-9 pr-10 text-base placeholder:text-zinc-400 sm:text-sm @min-[38rem]:w-56"
            />
            {filters.query && (
              <button
                className="absolute right-0 top-0 grid size-11 place-items-center"
                aria-label="Clear search"
                onClick={() => update({ query: "" })}
              >
                <X className="size-4" />
              </button>
            )}
          </div>
          <button
            className={cn(
              "flex min-h-11 min-w-11 justify-center items-center gap-2 rounded-xl border px-3 font-medium hover:bg-zinc-800",
              active.length || sorted
                ? "border-accent/40 bg-accent/10"
                : "border-zinc-800 text-zinc-300",
            )}
            onClick={() => setOpen(true)}
            aria-expanded={open}
            aria-haspopup="dialog"
          >
            <SlidersHorizontal className="size-4" />{" "}
            <span className="max-[360px]:sr-only">Filters</span>
          </button>
        </div>
      </div>
      {(active.length > 0 || sorted) && (
        <div className="mt-2 flex items-center gap-2 overflow-x-auto text-xs [&_button]:shrink-0">
          {active.map(({ key }) => (
            <button
              key={key}
              className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-lg bg-accent/10 px-3 capitalize"
              onClick={() => update({ [key]: "" })}
            >
              <span className="truncate">
                {key}: {filters[key]}
              </span>
              <X className="size-3 shrink-0" />
            </button>
          ))}
          {sorted && (
            <button
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-accent/10 px-3"
              onClick={() => update({ sort: "priority" })}
            >
              {sortLabels[filters.sort]}
              <X className="size-3" />
            </button>
          )}
          <button
            className="min-h-11 px-2 text-zinc-400 hover:text-zinc-100"
            onClick={clear}
          >
            Clear filters
          </button>
        </div>
      )}
      {typeof document !== "undefined" &&
        createPortal(
          <Dialog
            isOpen={open}
            onClose={() => setOpen(false)}
            aria-label="Filters and sorting"
            containerClassName="max-sm:items-end max-sm:p-0"
            className="max-h-[88dvh] max-w-md overflow-y-auto rounded-2xl bg-[var(--surface)] p-5 max-sm:rounded-b-none"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold">Filters & sort</h2>
              <button
                onClick={() => setOpen(false)}
                aria-label="Close filters"
                className="grid size-11 place-items-center"
              >
                <X className="size-5" />
              </button>
            </div>
            <div className="grid gap-4 text-sm text-zinc-300 [&_select]:mt-1.5 [&_select]:min-h-11 [&_select]:w-full [&_select]:rounded-lg [&_select]:border [&_select]:border-zinc-800 [&_select]:bg-zinc-950 [&_select]:px-3 [&_select]:text-base">
              <label>
                Sort by
                <select
                  value={filters.sort}
                  onChange={(e) =>
                    update({ sort: e.target.value as Filters["sort"] })
                  }
                >
                  {Object.entries(sortLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              {selectors.map(({ key, label, empty, values }) => (
                <label key={key} className="min-w-0">
                  {label}
                  <select
                    className={key !== "tag" ? "capitalize" : ""}
                    disabled={!values.length}
                    value={filters[key]}
                    onChange={(e) => update({ [key]: e.target.value })}
                  >
                    <option value="">{empty}</option>
                    {values.map((value) => (
                      <option key={value} value={value}>
                        {value}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <div className="mt-6 flex items-center justify-between gap-3 pb-[env(safe-area-inset-bottom)] text-sm font-semibold">
              <button className="min-h-11 px-2" onClick={clear}>
                Reset
              </button>
              <button
                className="min-h-11 rounded-xl bg-zinc-50 px-5 text-zinc-950"
                onClick={() => setOpen(false)}
              >
                Done
              </button>
            </div>
          </Dialog>,
          document.body,
        )}
    </>
  );
}
