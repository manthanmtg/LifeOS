"use client";

import {
  CalendarDays,
  ArrowDownWideNarrow,
  ChevronDown,
  List,
  LayoutGrid,
  Search,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { sortOptions, type BillSort } from "../helpers";

interface Props {
  query: string;
  onSearch: (value: string) => void;
  months: string[];
  month: string;
  setMonth: (month: string) => void;
  sort: BillSort;
  setSort: (sort: BillSort) => void;
  grid: boolean;
  setGrid: (grid: boolean) => void;
}

export default function BillsHeader({
  query,
  onSearch,
  months,
  month,
  setMonth,
  sort,
  setSort,
  grid,
  setGrid,
}: Props) {
  const select =
    "w-full appearance-none rounded-lg border border-zinc-800 h-11 @2xl:h-10 pl-9 pr-7 font-medium text-[13px] text-zinc-200 bg-(--surface) transition-colors hover:border-zinc-600";
  return (
    <div className="flex items-center flex-wrap gap-2 p-3 @2xl:p-4">
      <div className="relative flex items-center w-full @2xl:flex-1 min-w-0">
        <Search className="absolute left-3 size-4 text-zinc-400 pointer-events-none" />
        <input
          aria-label="Search bills"
          placeholder="Search bills…"
          value={query}
          onChange={(e) => onSearch(e.target.value)}
          className="w-full rounded-lg border border-zinc-800 bg-zinc-950/60 h-11 @2xl:h-10 px-9 text-base @2xl:text-sm placeholder:text-zinc-500 transition-colors hover:border-zinc-600"
        />
        {query && (
          <button
            onClick={() => onSearch("")}
            aria-label="Clear search"
            className="absolute right-0 grid place-items-center size-10 text-zinc-400 transition-colors hover:text-zinc-100"
          >
            <X size={16} />
          </button>
        )}
      </div>
      <div className="relative flex items-center flex-1 min-w-0 @2xl:flex-none @2xl:w-36">
        <CalendarDays
          size={16}
          className="pointer-events-none absolute left-3 text-zinc-400 @max-[19rem]:hidden"
        />
        <select
          aria-label="Filter by month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className={cn(
            select,
            "@max-[19rem]:pl-2",
            month && "border-accent hover:border-accent",
          )}
        >
          <option value="">All dates</option>
          {months.map((m) => (
            <option key={m} value={m}>
              {new Date(m + "-01").toLocaleDateString("en-US", {
                month: "short",
                year: "numeric",
                timeZone: "UTC",
              })}
            </option>
          ))}
        </select>
        <ChevronDown
          size={14}
          className="pointer-events-none absolute right-2 text-zinc-400"
        />
      </div>
      <div className="relative flex items-center @md:flex-1 @2xl:flex-none">
        <ArrowDownWideNarrow
          size={16}
          className="pointer-events-none absolute left-3.5 text-zinc-400"
        />
        <select
          title={sortOptions[sort]}
          aria-label="Sort bills"
          value={sort}
          onChange={(e) => setSort(e.target.value as BillSort)}
          className={cn(
            select,
            "@max-md:w-11 @max-md:px-0 @max-md:text-transparent",
          )}
        >
          {Object.entries(sortOptions).map(([value, label]) => (
            <option className="text-zinc-200" key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <ChevronDown
          size={14}
          className="hidden @md:block pointer-events-none absolute right-2 text-zinc-400"
        />
      </div>
      <div className="flex gap-0.5 p-0.5 rounded-lg bg-zinc-900 border border-zinc-800">
        {[List, LayoutGrid].map((Icon, i) => (
          <button
            key={i}
            aria-label={i ? "Grid view" : "List view"}
            aria-pressed={grid === !!i}
            onClick={() => setGrid(!!i)}
            className={cn(
              "grid size-[38px] @2xl:size-[34px] place-items-center rounded-md transition-colors",
              grid === !!i
                ? "bg-(--surface) text-accent shadow-sm ring-1 ring-zinc-800"
                : "text-zinc-400 hover:text-zinc-100",
            )}
          >
            <Icon size={17} />
          </button>
        ))}
      </div>
    </div>
  );
}
