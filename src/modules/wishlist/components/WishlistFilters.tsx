"use client";

import { useState } from "react";
import type { WishlistAggregateMetrics } from "../helpers";
import { Search, SlidersHorizontal } from "lucide-react";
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
      <div className="flex items-center gap-1.5 max-sm:overflow-x-auto max-sm:whitespace-nowrap sm:flex-wrap">
        {STATUS_TABS.map((tab) => {
          const active = statusFilter === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => onStatusChange(tab.value)}
              aria-pressed={active}
              className={cn(
                "min-h-11 px-2 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border",
                active
                  ? "bg-accent/15 text-accent border-accent/30"
                  : "bg-zinc-900/50 text-zinc-400 border-zinc-800 hover:text-zinc-200 hover:bg-zinc-900",
              )}
            >
              {tab.label} ({counts[tab.value]})
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-2 lg:grid-cols-4 gap-2 sm:[&_select]:block [&_select]:min-h-11 [&_select]:min-w-0">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search
            className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search wishes, stores, tags..."
            aria-label="Search wishlist items"
            className="min-h-11 w-full pl-9 pr-3 py-2 rounded-lg border border-zinc-800 bg-zinc-900/70 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-accent"
          />
        </div>

        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className={cn(
            "flex min-h-11 items-center gap-2 rounded-lg border border-zinc-800 px-3 text-sm sm:hidden",
            filtered && "border-accent text-accent",
          )}
        >
          <SlidersHorizontal className="size-4" /> Filters
        </button>
        <div
          className={cn(
            "col-span-full grid grid-cols-2 gap-2 sm:contents",
            !open && "max-sm:hidden",
          )}
        >
          <select
            value={priorityFilter}
            onChange={(e) =>
              onPriorityChange(e.target.value as WishlistPriority | "all")
            }
            aria-label="Filter by priority"
            className="px-3 py-2 rounded-lg border border-zinc-800 bg-zinc-900/70 text-sm text-zinc-200 focus:outline-none focus:border-accent"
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
            className="px-3 py-2 rounded-lg border border-zinc-800 bg-zinc-900/70 text-sm text-zinc-200 focus:outline-none focus:border-accent"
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
            className="px-3 py-2 rounded-lg border border-zinc-800 bg-zinc-900/70 text-sm text-zinc-200 focus:outline-none focus:border-accent"
          >
            <option value="priority">Sort: Priority</option>
            <option value="newest">Sort: Newest</option>
            <option value="price_asc">Sort: Price (Low → High)</option>
            <option value="price_desc">Sort: Price (High → Low)</option>
            <option value="target_date">Sort: Target Date</option>
          </select>
          <p className="self-center text-xs text-zinc-400 sm:hidden">
            {metrics.highPriorityCount} high priority or must-have
          </p>
        </div>
      </div>
    </div>
  );
}
