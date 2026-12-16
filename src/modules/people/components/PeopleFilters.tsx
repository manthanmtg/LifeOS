"use client";

import { cn } from "@/lib/utils";
import { RELATIONSHIPS, type Relationship } from "../types";
import type { PeopleFilterType } from "../insights";

const filters = [
  ["all", "Everyone"],
  ["favorites", "Inner circle"],
  ["upcoming", "Birthdays"],
  ["stale", "Catch up"],
] as const;

export default function PeopleFilters({
  activeFilter,
  onFilterChange,
  relationshipFilter,
  onRelationshipChange,
  counts,
}: {
  activeFilter: PeopleFilterType;
  onFilterChange: (value: PeopleFilterType) => void;
  relationshipFilter: Relationship | "all";
  onRelationshipChange: (value: Relationship | "all") => void;
  counts: Record<PeopleFilterType, number>;
}) {
  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 sm:border-b sm:border-zinc-700/60">
      <div className="flex w-full justify-between gap-1 border-b border-zinc-700/60 sm:w-auto sm:gap-6 sm:border-0">
        {filters.map(([key, label]) => (
          <button
            key={key}
            aria-pressed={activeFilter === key}
            onClick={() => onFilterChange(key)}
            className={cn(
              "flex min-h-12 items-center gap-2 border-b-2 text-xs font-medium sm:text-sm",
              activeFilter === key
                ? "border-zinc-50 text-zinc-50"
                : "border-transparent text-zinc-400 hover:text-zinc-100",
            )}
          >
            {label}
            {counts[key] > 0 && (
              <span className="hidden text-xs tabular-nums text-zinc-400 sm:inline">
                {counts[key]}
              </span>
            )}
          </button>
        ))}
      </div>
      <select
        aria-label="Relationship"
        value={relationshipFilter}
        onChange={(e) =>
          onRelationshipChange(e.target.value as Relationship | "all")
        }
        className="ml-auto min-h-10 bg-transparent text-sm font-medium text-zinc-300 capitalize"
      >
        <option className="bg-zinc-900" value="all">
          All relationships
        </option>
        {RELATIONSHIPS.map((r) => (
          <option className="bg-zinc-900" key={r} value={r}>
            {r}
          </option>
        ))}
      </select>
    </div>
  );
}
