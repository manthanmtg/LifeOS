"use client";

import { Search } from "lucide-react";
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
  { value: "active", label: "Active" },
  { value: "all", label: "All" },
  ...WISHLIST_STATUSES.map((status) => ({
    value: status,
    label: STATUS_LABELS[status],
  })),
];

export default function WishlistFilters({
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
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {STATUS_TABS.map((tab) => {
          const active = statusFilter === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => onStatusChange(tab.value)}
              aria-pressed={active}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border",
                active
                  ? "bg-accent/15 text-accent border-accent/30"
                  : "bg-zinc-900/50 text-zinc-400 border-zinc-800 hover:text-zinc-200 hover:bg-zinc-900",
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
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
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-zinc-800 bg-zinc-900/70 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-accent"
          />
        </div>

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
      </div>
    </div>
  );
}
