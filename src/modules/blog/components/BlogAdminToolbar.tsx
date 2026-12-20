"use client";
import { ArrowDownWideNarrow, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import type { BlogSummary, StatusFilter } from "../types";
export type PostSort = "updated" | "title" | "created";

export default function BlogAdminToolbar({
  stats,
  search,
  statusFilter,
  sort,
  onStatusChange,
  onSearchChange,
  onSort,
}: {
  stats: BlogSummary;
  search: string;
  statusFilter: StatusFilter;
  sort: PostSort;
  onStatusChange: (status: StatusFilter) => void;
  onSearchChange: (text: string) => void;
  onSort: (value: PostSort) => void;
}) {
  const filters = [
    ["all", "All posts", stats.total],
    ["draft", "Drafts", stats.drafts],
    ["published", "Published", stats.published],
    ["archived", "Archived", stats.archived],
  ] as const;
  return (
    <div className="flex flex-col gap-3 border-b border-zinc-800 px-4 pt-4 xl:flex-row xl:items-center xl:justify-between xl:pt-0">
      <div
        role="group"
        aria-label="Filter blog posts by status"
        className="flex justify-between gap-2 overflow-x-auto sm:justify-start sm:gap-5 xl:order-first"
      >
        {filters.map(([value, name, count]) => (
          <button
            key={value}
            onClick={() => onStatusChange(value)}
            aria-pressed={statusFilter === value}
            className={cn(
              "flex min-h-12 shrink-0 flex-col-reverse items-center justify-center gap-1 border-b-2 pb-2 text-xs font-medium sm:flex-row sm:gap-2 sm:pb-0 sm:text-sm focus-visible:-outline-offset-2 xl:min-h-18",
              statusFilter === value
                ? "border-accent text-zinc-100"
                : "border-transparent text-zinc-400 hover:text-zinc-100",
            )}
          >
            {name}
            <span
              className={cn(
                "rounded-md px-1.5 py-0.5 text-xs tabular-nums",
                statusFilter === value
                  ? "bg-accent/15 text-zinc-100"
                  : "bg-zinc-800/60",
              )}
            >
              {count}
            </span>
          </button>
        ))}
      </div>
      <div className="order-first flex min-w-0 gap-2 xl:order-last">
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-3 text-zinc-400 focus-within:border-accent xl:w-56">
          <Search size={16} />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label="Search blog posts"
            placeholder="Search posts, slugs, tags"
            className="min-h-10 min-w-0 flex-1 bg-transparent text-sm text-zinc-100 focus-visible:outline-none"
          />
        </label>
        <label className="relative flex items-center rounded-lg border border-zinc-800 focus-within:border-accent text-zinc-300 hover:bg-zinc-900">
          <ArrowDownWideNarrow
            className="pointer-events-none absolute left-3"
            size={16}
          />
          <select
            aria-label="Sort posts"
            value={sort}
            onChange={(e) => onSort(e.target.value as PostSort)}
            className="min-h-10 w-11 appearance-none rounded-lg bg-transparent text-sm max-sm:opacity-0 sm:pl-10 sm:w-auto sm:pr-3"
          >
            <option value="updated">Last edited</option>
            <option value="created">Newest first</option>
            <option value="title">Title A–Z</option>
          </select>
        </label>
      </div>
    </div>
  );
}
