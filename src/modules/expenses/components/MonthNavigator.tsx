"use client";

import { useId } from "react";
import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  RefreshCw,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Period } from "../lib/stats";

interface MonthNavigatorProps {
  period: Period;
  onChange: (period: Period) => void;
  onRefresh?: () => void;
  refreshing?: boolean;
  variant?: "pill" | "inline";
  className?: string;
}

const MONTHS = Array.from({ length: 12 }, (_, i) =>
  new Date(2020, i, 1).toLocaleString("default", { month: "long" }),
);

/** Prev/next + month/year jump controls shared by all themes. */
export default function MonthNavigator({
  period,
  onChange,
  onRefresh,
  refreshing = false,
  variant = "pill",
  className,
}: MonthNavigatorProps) {
  const monthId = useId();
  const yearId = useId();
  const go = (delta: number) => {
    const month = period.month + delta;
    if (month < 0) onChange({ year: period.year - 1, month: 11 });
    else if (month > 11) onChange({ year: period.year + 1, month: 0 });
    else onChange({ year: period.year, month });
  };

  const now = new Date();
  const currentYear = now.getFullYear();
  const thisPeriod: Period = {
    year: currentYear,
    month: now.getMonth(),
  };
  const isCurrent =
    thisPeriod.year === period.year && thisPeriod.month === period.month;
  const years = Array.from({ length: 6 }, (_, i) => currentYear - 3 + i);
  if (!years.includes(period.year)) {
    years.push(period.year);
    years.sort((a, b) => a - b);
  }

  const buttonClass =
    variant === "pill"
      ? "grid size-11 shrink-0 place-items-center bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-400 hover:text-zinc-50 hover:border-zinc-600 transition-all disabled:opacity-40"
      : "grid size-11 shrink-0 place-items-center text-zinc-500 hover:text-zinc-50 transition-colors";

  return (
    <div
      className={cn(
        "flex max-w-full items-start gap-1 lg:flex-wrap lg:items-center lg:gap-2",
        className,
      )}
    >
      <div
        className={cn(
          "flex min-w-0 max-w-full flex-wrap items-center lg:gap-1.5",
          variant === "pill" &&
            "bg-zinc-900/60 border border-zinc-800 rounded-xl p-0.5",
        )}
      >
        <button
          type="button"
          onClick={() => go(-1)}
          aria-label="Previous month"
          className={buttonClass}
        >
          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
        </button>

        <div className="flex min-w-0 flex-1 items-center gap-1 px-1 lg:gap-1.5">
          <CalendarDays
            className={cn(
              "hidden size-3.5 lg:block",
              variant === "pill" ? "text-accent" : "text-zinc-500",
            )}
            aria-hidden="true"
          />
          <label className="sr-only" htmlFor={monthId}>
            Month
          </label>
          <select
            id={monthId}
            value={period.month}
            onChange={(e) =>
              onChange({ ...period, month: Number(e.target.value) })
            }
            className={cn(
              "min-h-11 min-w-0 max-w-full cursor-pointer bg-transparent text-sm font-semibold focus-visible:outline-accent max-lg:appearance-none max-lg:underline max-lg:decoration-zinc-600 max-lg:underline-offset-4",
              variant === "pill"
                ? "text-zinc-50 tracking-tight"
                : "text-zinc-300",
            )}
          >
            {MONTHS.map((name, i) => (
              <option key={i} value={i} className="bg-zinc-900">
                {name}
              </option>
            ))}
          </select>
          <label className="sr-only" htmlFor={yearId}>
            Year
          </label>
          <select
            id={yearId}
            value={period.year}
            onChange={(e) =>
              onChange({ ...period, year: Number(e.target.value) })
            }
            className="min-h-11 w-auto cursor-pointer bg-transparent text-sm font-semibold tabular-nums text-zinc-50 focus-visible:outline-accent max-lg:appearance-none max-lg:underline max-lg:decoration-zinc-600 max-lg:underline-offset-4"
          >
            {years.map((y) => (
              <option key={y} value={y} className="bg-zinc-900">
                {y}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => go(1)}
          aria-label="Next month"
          className={buttonClass}
        >
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
        </button>

        {!isCurrent && (
          <button
            type="button"
            onClick={() => onChange(thisPeriod)}
            className="min-h-11 rounded-lg px-2.5 py-1 text-xs font-bold text-accent transition-colors hover:bg-accent/10 lg:min-h-0 lg:font-semibold tracking-normal"
          >
            Today
          </button>
        )}
      </div>

      {onRefresh && (
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          aria-label={refreshing ? "Refreshing expenses" : "Refresh expenses"}
          title="Refresh"
          className={cn(
            "grid size-11 shrink-0 place-items-center rounded-xl transition-all disabled:cursor-not-allowed disabled:opacity-50",
            variant === "pill"
              ? "bg-zinc-900/60 border border-zinc-800 text-zinc-400 hover:text-zinc-50 hover:border-zinc-600"
              : "text-zinc-500 hover:text-zinc-50 hover:bg-zinc-800/40",
          )}
        >
          <RefreshCw
            className={cn("size-3.5", refreshing && "animate-spin")}
            aria-hidden="true"
          />
        </button>
      )}
    </div>
  );
}
