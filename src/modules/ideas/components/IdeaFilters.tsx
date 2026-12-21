"use client";
import { useState, useId } from "react";
import {
  SlidersHorizontal,
  Columns3,
  List,
  ScanSearch,
  Search,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { button, field, panel, type View } from "../ui";
import { IDEA_STATUS_LABELS } from "../shared";
export const initialFilters = {
  searchQuery: "",
  statusFilter: "all",
  priorityFilter: "all",
  categoryFilter: "all",
};
export default function IdeaFilters({
  view,
  setView,
  filters,
  change,
  categories,
  count,
  reviewCount,
}: {
  view: View;
  setView: (v: View) => void;
  filters: typeof initialFilters;
  change: (f: typeof initialFilters) => void;
  categories: string[];
  count: number;
  reviewCount: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const activeCount = [
    filters.statusFilter,
    filters.priorityFilter,
    filters.categoryFilter,
  ].filter((value) => value !== "all").length;
  const active = Object.entries(initialFilters).some(
    ([k, v]) => filters[k as keyof typeof initialFilters] !== v,
  );
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className={cn(panel, "flex w-full rounded-xl p-0.5 @xl:w-auto")}>
          {(
            [
              ["board", "Board", Columns3],
              ["list", "List", List],
              ["review", "Review", ScanSearch],
            ] as const
          ).map(([key, title, Icon]) => (
            <button
              key={key}
              aria-pressed={key === view}
              onClick={() => setView(key)}
              className={cn(
                button,
                "flex-auto gap-1.5 rounded-lg px-1.5 @md:px-3",
                key === view && "bg-zinc-800 text-zinc-50",
              )}
            >
              <Icon className="size-4 shrink-0" />
              {title}
              {key === "review" && (
                <span className="text-xs tabular-nums text-zinc-400">
                  {reviewCount}
                </span>
              )}
            </button>
          ))}
        </div>
        <label className="relative min-w-0 flex-1 basis-32">
          <Search className="absolute left-3 top-3.5 size-4 text-zinc-400" />
          <input
            aria-label="Search ideas"
            type="search"
            className={cn(field, "pl-9")}
            placeholder="Search ideas"
            value={filters.searchQuery}
            onChange={(e) =>
              change({ ...filters, searchQuery: e.target.value })
            }
          />
        </label>
        <button
          type="button"
          className={cn(button, "@xl:hidden border border-zinc-800 px-3 gap-2")}
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded(!expanded)}
        >
          <SlidersHorizontal className="size-4" aria-hidden="true" /> Filters
          {activeCount > 0 && ` (${activeCount})`}
        </button>
        <div
          id={id}
          className={cn(
            "w-full grid-cols-1 @xs:grid-cols-3 gap-2 @xl:grid @4xl:w-auto",
            expanded ? "grid" : "hidden",
          )}
        >
          <select
            aria-label="Filter by status"
            className={cn(field, "px-1 text-sm @md:px-2 @4xl:w-32")}
            value={filters.statusFilter}
            onChange={(e) =>
              change({ ...filters, statusFilter: e.target.value })
            }
          >
            <option value="all">Status</option>
            {Object.entries(IDEA_STATUS_LABELS)
              .filter(([v]) => view !== "review" || v !== "archived")
              .map(([v, t]) => (
                <option key={v} value={v}>
                  {t}
                </option>
              ))}
          </select>
          <select
            aria-label="Filter by priority"
            className={cn(field, "px-1 text-sm @md:px-2 @4xl:w-32")}
            value={filters.priorityFilter}
            onChange={(e) =>
              change({ ...filters, priorityFilter: e.target.value })
            }
          >
            <option value="all">Priority</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <select
            aria-label="Filter by category"
            className={cn(field, "px-1 text-sm @md:px-2 @4xl:w-32")}
            value={filters.categoryFilter}
            onChange={(e) =>
              change({ ...filters, categoryFilter: e.target.value })
            }
          >
            <option value="all">Category</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
      </div>
      {active && (
        <div className="flex items-center justify-between text-sm text-zinc-400">
          <span aria-live="polite">
            {count} {count === 1 ? "result" : "results"}
          </span>
          <button className={button} onClick={() => change(initialFilters)}>
            <X className="size-4" />
            Clear filters
          </button>
        </div>
      )}
    </div>
  );
}
