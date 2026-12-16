"use client";

import ActionMenu from "@/components/ui/ActionMenu";
import { Search, SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import type { HealthFilterOption, HealthListFilter } from "./selectors";

interface HealthProfileToolbarProps {
  filterOptions: HealthFilterOption[];
  listFilter: HealthListFilter;
  onFilterChange: (filter: HealthListFilter) => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  visibleCount: number;
  totalCount: number;
}

export default function HealthProfileToolbar({
  filterOptions,
  listFilter,
  onFilterChange,
  searchQuery,
  onSearchChange,
  visibleCount,
  totalCount,
}: HealthProfileToolbarProps) {
  return (
    <div className="order-last flex w-full items-center gap-1 sm:order-none sm:w-auto">
      <label className="relative min-w-0 flex-1 sm:w-64 lg:w-80">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
        <input
          type="search"
          aria-label="Search health profiles"
          value={searchQuery}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Search profiles and records"
          className="min-h-11 w-full rounded-xl border border-zinc-800 bg-transparent pl-10 pr-2 text-sm text-zinc-100 placeholder:text-zinc-400 focus-visible:outline-accent"
        />
      </label>
      <p className="sr-only" role="status">
        Showing {visibleCount} of {totalCount} profiles
      </p>
      <ActionMenu
        icon={SlidersHorizontal}
        active={listFilter !== "all"}
        label="Filter health profiles"
      >
        {filterOptions.map((filter) => (
          <button
            key={filter.key}
            aria-pressed={listFilter === filter.key}
            aria-label={`${filter.label} · ${filter.count}`}
            onClick={() => onFilterChange(filter.key)}
            className={cn(
              "flex min-h-11 w-full items-center justify-between rounded-lg px-3 text-sm hover:bg-zinc-800",
              listFilter === filter.key
                ? "bg-accent/15 font-semibold text-zinc-50"
                : "text-zinc-300",
            )}
          >
            {filter.label}
            <span>{filter.count}</span>
          </button>
        ))}
      </ActionMenu>
    </div>
  );
}
