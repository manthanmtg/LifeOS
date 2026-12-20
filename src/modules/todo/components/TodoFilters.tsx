"use client";
import { cn } from "@/lib/utils";
import { filters, type Filter } from "../tasks";
interface Props {
  activeFilter: Filter;
  onFilterChange: (filter: Filter) => void;
  counts: Record<Filter, number>;
}
export default function TodoFilters({
  activeFilter,
  onFilterChange,
  counts,
}: Props) {
  return (
    <div
      role="group"
      aria-label="Filter tasks"
      className="flex flex-wrap justify-between @xl:justify-start @xl:gap-x-3"
    >
      {(Object.keys(filters) as Filter[]).map((id) => {
        const selected = id === activeFilter;
        return (
          <button
            key={id}
            aria-pressed={selected}
            aria-label={filters[id] + " filter, " + counts[id]}
            onClick={() => onFilterChange(id)}
            className={cn(
              "inline-flex min-h-11 items-center gap-1.5 border-b-2 px-1 text-xs @[20rem]:text-sm font-medium transition-colors @xl:px-2",
              selected
                ? "border-accent text-zinc-50"
                : "border-transparent text-zinc-400 hover:text-zinc-50",
            )}
          >
            {id === "high" ? (
              <span>
                High<span className="hidden @xl:inline"> priority</span>
              </span>
            ) : (
              filters[id]
            )}
            <span
              className={cn(
                "rounded-md px-1.5 py-0.5 text-xs tabular-nums",
                !selected && "hidden @xl:inline",
                selected
                  ? "bg-accent/10"
                  : id === "overdue" && counts[id]
                    ? "bg-danger/10 text-zinc-100"
                    : "bg-zinc-800/60",
              )}
            >
              {counts[id]}
            </span>
          </button>
        );
      })}
    </div>
  );
}
