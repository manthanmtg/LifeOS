"use client";

import { useState, useEffect, useRef, useMemo, type ReactNode } from "react";
import {
  Search,
  X,
  ArrowUpDown,
  LayoutGrid,
  List,
  SlidersHorizontal,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  EMPTY_FILTERS,
  STATUSES,
  TYPES,
  STATUS_LABELS,
  TYPE_LABELS,
  type BingeItem,
  type BingeSortField,
  type BingeViewMode,
  type LibraryFilters,
} from "../types";
import BingeSheet from "./BingeSheet";
import { genresOf } from "./helpers";

interface BingeFiltersProps {
  items: BingeItem[];
  searchQuery: string;
  onSearchChange: (query: string) => void;
  statusFilter: string;
  onStatusFilterChange: (status: string) => void;
  filters: LibraryFilters;
  onFiltersChange: (filters: LibraryFilters) => void;
  sortField: BingeSortField;
  onSortFieldChange: (sort: BingeSortField) => void;
  viewMode: BingeViewMode;
  onViewModeChange: (mode: BingeViewMode) => void;
  statusCounts: Record<string, number>;
  totalVisible: number;
  onResetFilters: () => void;
  actions?: ReactNode;
}

const labels = {
  type: "Type",
  genre: "Genre",
  platform: "Platform",
  year: "Release year",
  rating: "Minimum rating",
};
const fields = Object.keys(labels) as (keyof LibraryFilters)[];
function optionLabel(field: keyof LibraryFilters, value: string) {
  if (field === "type") return TYPE_LABELS[value];
  return field === "rating"
    ? value === "10"
      ? "10/10"
      : value + " or higher"
    : value;
}

export default function BingeFilters({
  items,
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  filters,
  onFiltersChange,
  sortField,
  onSortFieldChange,
  viewMode,
  onViewModeChange,
  statusCounts,
  totalVisible,
  onResetFilters,
  actions,
}: BingeFiltersProps) {
  const [open, setOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const active = fields.filter((key) => filters[key]);
  const options = useMemo(
    () => ({
      type: TYPES,
      genre: Array.from(
        new Set(items.flatMap((item) => genresOf(item.payload.genre))),
      ).sort(),
      platform: Array.from(
        new Set(
          items.map((item) => item.payload.platform || "").filter(Boolean),
        ),
      ).sort(),
      year: Array.from(
        new Set(
          items.map((item) => String(item.payload.year || "")).filter(Boolean),
        ),
      )
        .sort()
        .reverse(),
      rating: Array.from({ length: 10 }, (_, i) => String(i + 1)),
    }),
    [items],
  );

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if (
        event.key !== "/" ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.defaultPrevented ||
        document.querySelector('[aria-modal="true"]') ||
        (event.target instanceof HTMLElement &&
          (event.target.isContentEditable ||
            event.target.closest("input,textarea,select")))
      )
        return;
      event.preventDefault();
      searchRef.current?.focus();
    }
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  const statuses = ["all", ...STATUSES];
  const count = (s: string) => (s === "all" ? items.length : statusCounts[s]);
  const filterButton = (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={
        active.length ? `Filters, ${active.length} active` : "Filters"
      }
      onClick={() => setOpen(true)}
      className={cn(
        "flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg px-2 text-sm hover:bg-zinc-800",
        active.length && "bg-accent/10",
      )}
    >
      <SlidersHorizontal className="size-4" />
      <span className="hidden @[385px]:inline @[680px]:hidden @[880px]:inline">
        Filters
      </span>
      {active.length > 0 && (
        <span className="text-xs font-semibold">{active.length}</span>
      )}
    </button>
  );

  return (
    <div className="sticky top-[calc(3rem+env(safe-area-inset-top))] z-20 space-y-2 bg-zinc-950 pt-1 lg:top-0 [@media(max-height:500px)]:static">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
        <h1 className="mr-auto text-2xl font-bold tracking-tight @xl:text-3xl">
          Binge
        </h1>
        <div className="order-last flex w-full items-center gap-2 @[680px]:order-none @[680px]:max-w-[min(36%,350px)]">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-3.5 size-4 text-zinc-400" />
            <input
              ref={searchRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search library"
              aria-label="Search binge items"
              aria-keyshortcuts="/"
              className="h-11 w-full rounded-xl border border-zinc-800 bg-zinc-900 pl-10 pr-11 text-base placeholder:text-zinc-400 focus:border-accent @xl:text-sm"
            />
            {searchQuery ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  onSearchChange("");
                  searchRef.current?.focus();
                }}
                className="absolute right-0 top-0 grid size-11 place-items-center text-zinc-400"
              >
                <X className="size-4" />
              </button>
            ) : (
              <kbd
                aria-hidden="true"
                className="absolute right-3 top-3 hidden rounded border border-zinc-700 px-1.5 text-xs text-zinc-400 pointer-fine:@lg:block"
              >
                /
              </kbd>
            )}
          </div>
        </div>
        {actions}
      </div>
      <div className="flex items-center gap-1 border-b border-zinc-800 pb-1 @[680px]:pb-0">
        <div
          role="group"
          aria-label="Filter by watch status"
          className="mr-auto hidden items-center gap-3 @[680px]:flex @[880px]:gap-5"
        >
          {statuses.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={statusFilter === s}
              onClick={() => onStatusFilterChange(s)}
              className={cn(
                "flex min-h-12 min-w-11 items-center gap-1 border-b-2 text-xs whitespace-nowrap @[880px]:text-sm font-medium hover:text-zinc-50",
                statusFilter === s
                  ? "border-accent text-zinc-50"
                  : "border-transparent text-zinc-400",
              )}
            >
              {STATUS_LABELS[s] || "All"}{" "}
              <span className="text-xs tabular-nums text-zinc-400">
                {count(s)}
              </span>
            </button>
          ))}
        </div>
        <select
          aria-label="Watch status"
          value={statusFilter}
          onChange={(e) => onStatusFilterChange(e.target.value)}
          className="mr-auto h-11 min-w-0 max-w-44 flex-1 bg-transparent text-sm font-medium @[680px]:hidden"
        >
          {statuses.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s] || "All titles"} ({count(s)})
            </option>
          ))}
        </select>
        {filterButton}
        <div className="relative shrink-0">
          <ArrowUpDown className="pointer-events-none absolute top-3.5 left-3.5 size-4 text-zinc-400" />
          <select
            value={sortField}
            onChange={(e) =>
              onSortFieldChange(e.target.value as BingeSortField)
            }
            aria-label="Sort titles"
            title="Sort titles"
            className="h-11 w-11 appearance-none rounded-lg bg-transparent text-transparent hover:bg-zinc-800 @[880px]:w-auto @[880px]:pl-9 @[880px]:pr-2 @[880px]:text-sm @[880px]:text-zinc-300 [&_option]:text-zinc-100 [&_option]:bg-zinc-900"
          >
            <option value="recent">Recently added</option>
            <option value="rating">Highest rated</option>
            <option value="title">Title (A–Z)</option>
            <option value="year">Release year</option>
          </select>
        </div>
        <div role="group" aria-label="Layout view" className="flex shrink-0">
          {(["grid", "list"] as const).map((mode) => {
            const Icon = mode === "grid" ? LayoutGrid : List;
            return (
              <button
                type="button"
                key={mode}
                aria-label={mode === "grid" ? "Grid view" : "List view"}
                aria-pressed={mode === viewMode}
                onClick={() => onViewModeChange(mode)}
                className={cn(
                  "grid size-11 place-items-center rounded-lg hover:bg-zinc-800",
                  mode === viewMode
                    ? "bg-accent/10 text-accent @max-[355px]:hidden"
                    : "text-zinc-400",
                )}
              >
                <Icon className="size-[18px]" />
              </button>
            );
          })}
        </div>
      </div>
      {(active.length > 0 || statusFilter !== "all" || searchQuery.trim()) && (
        <div className="flex flex-wrap items-center gap-x-2">
          <span role="status" className="mr-auto text-xs text-zinc-400">
            {totalVisible} of {items.length} titles
          </span>
          {active.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => onFiltersChange({ ...filters, [key]: "" })}
              aria-label={`Remove ${labels[key]} filter`}
              className="flex min-h-11 min-w-11 max-w-full items-center gap-2 rounded-lg px-2 text-xs font-medium hover:bg-zinc-800"
            >
              <span className="truncate">{optionLabel(key, filters[key])}</span>
              <X className="size-3 shrink-0" />
            </button>
          ))}
          <button
            type="button"
            className="min-h-11 px-2 text-xs font-medium underline underline-offset-4"
            onClick={onResetFilters}
          >
            Reset
          </button>
        </div>
      )}
      {open && (
        <BingeSheet title="Filters" onClose={() => setOpen(false)}>
          <div className="grid grid-cols-2 gap-3">
            {fields.map((key) => (
              <label
                key={key}
                className={cn(
                  "min-w-0 space-y-1 text-sm",
                  key === "type" && "col-span-2",
                )}
              >
                <span>{labels[key]}</span>
                <select
                  value={filters[key]}
                  onChange={(e) =>
                    onFiltersChange({ ...filters, [key]: e.target.value })
                  }
                  className="block h-11 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 text-base"
                >
                  <option value="">Any</option>
                  {options[key].map((value) => (
                    <option key={value} value={value}>
                      {optionLabel(key, value)}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <div className="mt-5 flex justify-between gap-2">
            <button
              type="button"
              className="min-h-11 px-2 text-sm"
              onClick={() => onFiltersChange(EMPTY_FILTERS)}
            >
              Clear filters
            </button>
            <button
              type="button"
              className="min-h-11 rounded-lg bg-accent px-4 text-sm font-semibold text-zinc-950"
              onClick={() => setOpen(false)}
            >
              Show {totalVisible} {totalVisible === 1 ? "title" : "titles"}
            </button>
          </div>
        </BingeSheet>
      )}
    </div>
  );
}
