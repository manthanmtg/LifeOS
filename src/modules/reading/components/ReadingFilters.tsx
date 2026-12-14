"use client";

import { useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { ReadingType } from "../types";

interface ReadingFiltersProps {
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  statusFilter: string;
  setStatusFilter: (status: string) => void;
  typeFilter: string;
  setTypeFilter: (type: string) => void;
  tagFilter: string;
  setTagFilter: (tag: string) => void;
  allTypes: ReadingType[];
  allUniqueTags: string[];
  totalVisible?: number;
  totalItems?: number;
}

const filterButtonBase =
  "min-h-[40px] sm:min-h-[34px] px-3 py-1.5 rounded-lg text-xs border transition-all shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950";

export function ReadingFilters({
  searchQuery,
  setSearchQuery,
  statusFilter,
  setStatusFilter,
  typeFilter,
  setTypeFilter,
  tagFilter,
  setTagFilter,
  allTypes,
  allUniqueTags,
  totalVisible,
  totalItems,
}: ReadingFiltersProps) {
  const [pickerOpen, setPickerOpen] = useState(false);

  const activePickerCount =
    (typeFilter !== "all" ? 1 : 0) + (tagFilter !== "all" ? 1 : 0);

  return (
    <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/55 backdrop-blur-sm p-3 sm:p-4 space-y-2.5 shadow-sm shadow-zinc-950/40">
      <div className="flex flex-col md:flex-row md:items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search
            aria-hidden="true"
            className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search title, domain, notes"
            aria-label="Search reading queue"
            className="w-full min-h-[44px] md:min-h-[38px] bg-zinc-950/70 border border-zinc-800 rounded-xl pl-10 pr-9 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950 hover:border-zinc-700 transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800/70 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0 md:shrink-0">
          <div
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0"
            role="group"
            aria-label="Filter by read status"
          >
            {[
              { key: "unread", label: "Unread" },
              { key: "read", label: "Read" },
              { key: "all", label: "All" },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setStatusFilter(item.key)}
                aria-pressed={statusFilter === item.key}
                className={cn(
                  filterButtonBase,
                  statusFilter === item.key
                    ? "bg-accent/15 border-accent/35 text-accent font-medium"
                    : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-300",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPickerOpen((prev) => !prev)}
              aria-expanded={pickerOpen}
              aria-controls="reading-filter-picker"
              className={cn(
                filterButtonBase,
                "inline-flex items-center gap-1.5",
                pickerOpen || activePickerCount > 0
                  ? "bg-accent/15 border-accent/35 text-accent font-medium"
                  : "bg-zinc-900 border-zinc-800 text-zinc-300 hover:text-zinc-100 hover:border-zinc-700",
              )}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span>Filters</span>
              {activePickerCount > 0 && (
                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-zinc-50 tabular-nums">
                  {activePickerCount}
                </span>
              )}
            </button>

            {typeof totalVisible === "number" && (
              <p className="text-xs text-zinc-500 tabular-nums shrink-0">
                {totalVisible}
                {typeof totalItems === "number" && totalVisible !== totalItems
                  ? ` / ${totalItems}`
                  : ""}
              </p>
            )}
          </div>
        </div>
      </div>

      {!pickerOpen && activePickerCount > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {typeFilter !== "all" && (
            <button
              type="button"
              onClick={() => setTypeFilter("all")}
              className="inline-flex items-center gap-1 rounded-lg border border-accent/30 bg-accent/10 px-2.5 py-1 text-xs text-accent hover:bg-accent/15 transition-colors capitalize"
            >
              <span>Type: {typeFilter}</span>
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          )}
          {tagFilter !== "all" && (
            <button
              type="button"
              onClick={() => setTagFilter("all")}
              className="inline-flex items-center gap-1 rounded-lg border border-accent/30 bg-accent/10 px-2.5 py-1 text-xs text-accent hover:bg-accent/15 transition-colors max-w-full"
            >
              <span className="truncate">Tag: {tagFilter}</span>
              <X className="w-3 h-3 shrink-0" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setTypeFilter("all");
              setTagFilter("all");
            }}
            className="text-xs text-zinc-400 hover:text-zinc-200 px-1.5 py-1 transition-colors"
          >
            Clear filters
          </button>
        </div>
      )}

      {pickerOpen && (
        <div
          id="reading-filter-picker"
          className="pt-2.5 border-t border-zinc-800/60 grid grid-cols-1 sm:grid-cols-2 gap-2.5"
        >
          <div className="min-w-0">
            <label
              htmlFor="reading-filter-type"
              className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-1"
            >
              Content Type
            </label>
            <select
              id="reading-filter-type"
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value)}
              className="w-full min-h-[44px] sm:min-h-[38px] bg-zinc-950/70 border border-zinc-800 rounded-xl px-3 py-2 text-xs sm:text-sm text-zinc-200 capitalize focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              <option value="all">All Types</option>
              {allTypes.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="reading-filter-tag"
              className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-1"
            >
              Tag{allUniqueTags.length > 0 ? ` (${allUniqueTags.length})` : ""}
            </label>
            <select
              id="reading-filter-tag"
              value={tagFilter}
              onChange={(event) => setTagFilter(event.target.value)}
              disabled={allUniqueTags.length === 0}
              className="w-full min-h-[44px] sm:min-h-[38px] bg-zinc-950/70 border border-zinc-800 rounded-xl px-3 py-2 text-xs sm:text-sm text-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:opacity-50"
            >
              <option value="all">
                {allUniqueTags.length === 0 ? "No tags yet" : "All Tags"}
              </option>
              {allUniqueTags.map((tag) => (
                <option key={tag} value={tag}>
                  {tag}
                </option>
              ))}
            </select>
          </div>

          {activePickerCount > 0 && (
            <div className="sm:col-span-2 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setTypeFilter("all");
                  setTagFilter("all");
                }}
                className="text-xs text-zinc-400 hover:text-zinc-200 px-2 py-1 rounded-lg hover:bg-zinc-800/60 transition-colors"
              >
                Clear type & tag filters
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
