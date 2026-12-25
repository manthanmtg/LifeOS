"use client";

import { useState } from "react";
import type { WishlistAggregateMetrics } from "../helpers";
import { Search, SlidersHorizontal, LayoutGrid, List } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  PRIORITY_LABELS,
  STATUS_LABELS,
  WISHLIST_PRIORITIES,
  WISHLIST_STATUSES,
  type WishlistPriority,
  type WishlistSortOption,
  type WishlistStatus,
} from "../types";

interface WishlistFiltersProps {
  home: boolean;
  rows: boolean;
  onToggleView: () => void;
  metrics: WishlistAggregateMetrics;
  statusFilter: WishlistStatus | "all" | "active";
  onStatusChange: (value: WishlistStatus | "all" | "active") => void;
  priorityFilter: WishlistPriority | "all";
  onPriorityChange: (value: WishlistPriority | "all") => void;
  categoryFilter: string;
  onCategoryChange: (value: string) => void;
  categories: string[];
  searchQuery: string;
  onSearchChange: (value: string) => void;
  sortBy: WishlistSortOption;
  onSortChange: (value: WishlistSortOption) => void;
}

const STATUS_TABS: Array<{
  value: WishlistStatus | "all" | "active";
  label: string;
}> = [
  ...WISHLIST_STATUSES.map((status) => ({
    value: status,
    label: STATUS_LABELS[status],
  })),
  { value: "all", label: "All" },
];

export default function WishlistFilters({
  home,
  rows,
  onToggleView,
  metrics,
  statusFilter,
  onStatusChange,
  priorityFilter,
  onPriorityChange,
  categoryFilter,
  onCategoryChange,
  categories,
  searchQuery,
  onSearchChange,
  sortBy,
  onSortChange,
}: WishlistFiltersProps) {
  const [open, setOpen] = useState(false);
  const filtered =
    priorityFilter !== "all" ||
    categoryFilter !== "all" ||
    sortBy !== "priority";
  const counts = {
    wanted: metrics.wantedCount,
    active: metrics.activeCount,
    purchased: metrics.purchasedCount,
    archived: metrics.archivedCount,
    all: metrics.totalItems,
  };
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search
            className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={home ? "Search lists and wishes…" : "Search wishes…"}
            aria-label="Search wishlist items"
            className="min-h-11 w-full pl-9 pr-3 py-2 rounded-lg border border-zinc-800 bg-zinc-900/70 text-base sm:text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent"
          />
        </div>

        {!home && (
          <>
            <button
              type="button"
              aria-label="Filters and sorting"
              aria-expanded={open}
              aria-controls="wishlist-filter-controls"
              onClick={() => setOpen(!open)}
              className={cn(
                "flex min-h-11 items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                filtered && "border-accent text-accent",
              )}
            >
              <SlidersHorizontal className="size-4" aria-hidden="true" />
              <span className="hidden sm:block">Filters</span>
            </button>
            <button
              type="button"
              aria-label={rows ? "Grid view" : "List view"}
              onClick={onToggleView}
              className="grid size-11 place-items-center rounded-xl border border-zinc-800 bg-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {rows ? (
                <LayoutGrid className="size-4" aria-hidden="true" />
              ) : (
                <List className="size-4" aria-hidden="true" />
              )}
            </button>
          </>
        )}
      </div>
      {!home && open && (
        <div
          id="wishlist-filter-controls"
          className="grid gap-2 sm:grid-cols-3 [&_select]:min-h-11 [&_select]:min-w-0"
        >
          <select
            value={priorityFilter}
            onChange={(e) =>
              onPriorityChange(e.target.value as WishlistPriority | "all")
            }
            aria-label="Filter by priority"
            className="px-3 py-2 rounded-lg border border-zinc-800 bg-zinc-900/70 text-sm text-zinc-200 focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent"
          >
            <option value="all">All Priorities</option>
            {WISHLIST_PRIORITIES.map((priority) => (
              <option key={priority} value={priority}>
                {PRIORITY_LABELS[priority]}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => onCategoryChange(e.target.value)}
            aria-label="Filter by category"
            className="px-3 py-2 rounded-lg border border-zinc-800 bg-zinc-900/70 text-sm text-zinc-200 focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent"
          >
            <option value="all">All Categories</option>
            {categories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value as WishlistSortOption)}
            aria-label="Sort wishes"
            className="px-3 py-2 rounded-lg border border-zinc-800 bg-zinc-900/70 text-sm text-zinc-200 focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent"
          >
            <option value="priority">Sort: Priority</option>
            <option value="newest">Sort: Newest</option>
            <option value="price_asc">Sort: Price (Low → High)</option>
            <option value="price_desc">Sort: Price (High → Low)</option>
            <option value="target_date">Sort: Target Date</option>
          </select>
        </div>
      )}
      {!home && (
        <div
          role="group"
          aria-label="Filter by status"
          className="flex items-center gap-3 sm:gap-5 flex-wrap border-b border-zinc-800"
        >
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => onStatusChange(tab.value)}
                aria-pressed={active}
                className={cn(
                  "min-h-11 border-b-2 text-xs font-semibold sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                  active
                    ? "text-accent border-accent"
                    : "text-zinc-400 border-transparent hover:text-zinc-200",
                )}
              >
                {tab.label}
                {active && (
                  <span className="hidden sm:inline">
                    {" "}
                    ({counts[tab.value]})
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
