"use client";

import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PortfolioStatusFilter } from "../lib/emi-view-model";

interface LoanFiltersProps {
  query: string;
  onQueryChange: (query: string) => void;
  status: PortfolioStatusFilter;
  onStatusChange: (status: PortfolioStatusFilter) => void;
  counts: { active: number; closed: number; all: number };
  density?: "toolbar" | "navigator";
}

const PRESSABLE =
  "transition-colors duration-200 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100";

const OPTIONS: Array<{ id: PortfolioStatusFilter; label: string }> = [
  { id: "active", label: "Active" },
  { id: "closed", label: "Closed" },
  { id: "all", label: "All" },
];

export default function LoanFilters({
  query,
  onQueryChange,
  status,
  onStatusChange,
  counts,
  density = "toolbar",
}: LoanFiltersProps) {
  const isNavigator = density === "navigator";

  return (
    <div
      data-testid="loan-filters"
      className={cn(
        "flex flex-col gap-3",
        !isNavigator &&
          "pt-2 @min-[42rem]:flex-row @min-[42rem]:items-center @min-[42rem]:justify-between",
      )}
    >
      <div className="flex flex-wrap items-center gap-4">
        {!isNavigator && (
          <h2 className="hidden text-xl font-bold tracking-tight @min-[52rem]:block">
            Your loans
          </h2>
        )}
        <div
          role="group"
          aria-label="Loan status filter"
          className={cn(
            "flex w-full rounded-xl bg-zinc-800/50 p-1",
            !isNavigator && "@min-[42rem]:w-auto",
          )}
        >
          {OPTIONS.map((option) => {
            const selected = status === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={selected}
                onClick={() => onStatusChange(option.id)}
                className={cn(
                  "flex min-h-11 flex-auto whitespace-nowrap items-center justify-center gap-1.5 rounded-lg px-1 text-sm font-semibold",
                  !isNavigator && "@min-[42rem]:px-3.5",
                  PRESSABLE,
                  selected
                    ? "bg-[var(--surface)] text-zinc-50 shadow-sm"
                    : "text-zinc-400 hover:text-zinc-100",
                )}
              >
                {option.label}{" "}
                <span
                  className={cn(
                    "min-w-5 rounded-md px-1 text-xs leading-5",
                    selected
                      ? "bg-accent/15 text-[color-mix(in_srgb,var(--accent)_60%,var(--zinc-50))]"
                      : "bg-zinc-800/60",
                  )}
                >
                  {counts[option.id]}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <label
        className={cn("relative min-w-0", !isNavigator && "@min-[42rem]:w-72")}
      >
        <span className="sr-only">Search by loan or lender</span>
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-zinc-400"
        />
        <input
          type="search"
          placeholder="Search by loan or lender"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          className="min-h-11 w-full rounded-xl border border-zinc-800 bg-[var(--surface)] py-2 pl-10 pr-3 text-base text-zinc-100 transition-colors placeholder:text-zinc-500 focus:border-accent sm:text-sm"
        />
      </label>
    </div>
  );
}
