"use client";

import { motion } from "framer-motion";
import {
  Search,
  X,
  ArrowUpDown,
  LayoutGrid,
  List,
  RotateCcw,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  STATUSES,
  TYPES,
  STATUS_LABELS,
  STATUS_STYLES,
  TYPE_LABELS,
  TYPE_STYLES,
  type BingeSortField,
  type BingeViewMode,
} from "../types";

interface BingeFiltersProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  statusFilter: string;
  onStatusFilterChange: (status: string) => void;
  typeFilter: string;
  onTypeFilterChange: (type: string) => void;
  sortField?: BingeSortField;
  onSortFieldChange?: (sort: BingeSortField) => void;
  viewMode?: BingeViewMode;
  onViewModeChange?: (mode: BingeViewMode) => void;
  statusCounts?: Record<string, number>;
  totalVisible: number;
  totalItems: number;
  onResetFilters?: () => void;
}

const SORT_OPTIONS: { value: BingeSortField; label: string }[] = [
  { value: "recent", label: "Recently Added" },
  { value: "rating", label: "Highest Rated" },
  { value: "title", label: "Title (A–Z)" },
  { value: "year", label: "Release Year" },
];

export default function BingeFilters({
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  typeFilter,
  onTypeFilterChange,
  sortField = "recent",
  onSortFieldChange,
  viewMode = "grid",
  onViewModeChange,
  statusCounts,
  totalVisible,
  totalItems,
  onResetFilters,
}: BingeFiltersProps) {
  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    statusFilter !== "all" ||
    typeFilter !== "all";

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.1, duration: 0.25 }}
      className="rounded-2xl border border-zinc-800 bg-zinc-900/75 p-3.5 sm:p-4 space-y-3"
    >
      {/* Search + Sort + View Mode */}
      <div className="flex flex-col gap-2.5 md:flex-row md:items-center">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search title, genre, platform..."
            aria-label="Search binge items"
            className="w-full min-h-11 bg-zinc-950/75 border border-zinc-800 rounded-xl pl-10 pr-10 py-2 text-base sm:text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-accent/35 transition-shadow"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/80 transition-colors touch-manipulation"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between md:justify-end gap-2 shrink-0">
          {onSortFieldChange && (
            <div className="relative flex items-center flex-1 sm:flex-initial">
              <ArrowUpDown
                aria-hidden="true"
                className="w-3.5 h-3.5 text-zinc-500 absolute left-3 pointer-events-none"
              />
              <select
                value={sortField}
                onChange={(e) =>
                  onSortFieldChange(e.target.value as BingeSortField)
                }
                aria-label="Sort titles"
                className="w-full sm:w-auto min-h-11 bg-zinc-950/75 border border-zinc-800 rounded-xl pl-8 pr-7 py-2 text-base sm:text-xs font-medium text-zinc-200 focus:outline-none focus:ring-2 focus:ring-accent/35"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {onViewModeChange && (
            <div
              role="group"
              aria-label="Layout view"
              className="inline-flex items-center rounded-xl border border-zinc-800 bg-zinc-950/75 p-0.5 shrink-0"
            >
              <button
                type="button"
                onClick={() => onViewModeChange("grid")}
                aria-label="Grid view"
                aria-pressed={viewMode === "grid"}
                className={cn(
                  "inline-flex h-10 w-10 items-center justify-center rounded-lg transition-colors touch-manipulation",
                  viewMode === "grid"
                    ? "bg-accent/15 text-accent"
                    : "text-zinc-500 hover:text-zinc-300",
                )}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onViewModeChange("list")}
                aria-label="List view"
                aria-pressed={viewMode === "list"}
                className={cn(
                  "inline-flex h-10 w-10 items-center justify-center rounded-lg transition-colors touch-manipulation",
                  viewMode === "list"
                    ? "bg-accent/15 text-accent"
                    : "text-zinc-500 hover:text-zinc-300",
                )}
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          )}

          <p className="text-xs text-zinc-500 tabular-nums whitespace-nowrap pl-1">
            {totalVisible}
            {totalVisible !== totalItems && ` / ${totalItems}`} items
          </p>
        </div>
      </div>

      {/* Status filters — horizontal scroll rail on mobile, wrap on tablet/desktop */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="group"
          aria-label="Filter by watch status"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar sm:flex-wrap pb-0.5 sm:pb-0"
        >
          <button
            type="button"
            onClick={() => onStatusFilterChange("all")}
            aria-pressed={statusFilter === "all"}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors duration-200 touch-manipulation",
              statusFilter === "all"
                ? "bg-accent/15 border-accent/35 text-accent"
                : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700",
            )}
          >
            <span>All</span>
            {statusCounts && (
              <span className="text-zinc-500 tabular-nums">{totalItems}</span>
            )}
          </button>
          {STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onStatusFilterChange(s)}
              aria-pressed={statusFilter === s}
              className={cn(
                "inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors duration-200 touch-manipulation",
                statusFilter === s
                  ? STATUS_STYLES[s]
                  : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700",
              )}
            >
              <span>{STATUS_LABELS[s]}</span>
              {statusCounts && (
                <span className="opacity-70 tabular-nums">
                  {statusCounts[s] ?? 0}
                </span>
              )}
            </button>
          ))}
        </div>

        {hasActiveFilters && onResetFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex min-h-10 self-start sm:self-auto shrink-0 items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950/60 px-3 py-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-200 hover:border-zinc-700 transition-colors touch-manipulation"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* Type filters */}
      <div
        role="group"
        aria-label="Filter by content type"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar sm:flex-wrap pb-0.5 sm:pb-0"
      >
        <button
          type="button"
          onClick={() => onTypeFilterChange("all")}
          aria-pressed={typeFilter === "all"}
          className={cn(
            "inline-flex min-h-11 shrink-0 items-center justify-center px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors duration-200 touch-manipulation",
            typeFilter === "all"
              ? "bg-accent/15 border-accent/35 text-accent"
              : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700",
          )}
        >
          All Types
        </button>
        {TYPES.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => onTypeFilterChange(t)}
            aria-pressed={typeFilter === t}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center justify-center px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors duration-200 touch-manipulation",
              typeFilter === t
                ? TYPE_STYLES[t]
                : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700",
            )}
          >
            {TYPE_LABELS[t]}
          </button>
        ))}
      </div>
    </motion.div>
  );
}
