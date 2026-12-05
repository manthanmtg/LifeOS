"use client";

import { ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Period } from "../lib/stats";

interface MonthNavigatorProps {
  period: Period;
  onChange: (period: Period) => void;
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
  variant = "pill",
  className,
}: MonthNavigatorProps) {
  const go = (delta: number) => {
    const month = period.month + delta;
    if (month < 0) onChange({ year: period.year - 1, month: 11 });
    else if (month > 11) onChange({ year: period.year + 1, month: 0 });
    else onChange({ year: period.year, month });
  };

  const thisPeriod: Period = { year: new Date().getFullYear(), month: new Date().getMonth() };
  const isCurrent = thisPeriod.year === period.year && thisPeriod.month === period.month;

  const buttonClass =
    variant === "pill"
      ? "p-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-400 hover:text-zinc-50 hover:border-zinc-600 transition-all disabled:opacity-40"
      : "px-2 py-1 text-zinc-500 hover:text-zinc-50 transition-colors";

  return (
    <div
      className={cn(
        "flex items-center gap-2",
        variant === "pill" &&
          "bg-zinc-900/60 border border-zinc-800 rounded-2xl p-1.5 backdrop-blur-sm",
        className,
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

      <div className="flex items-center gap-1.5 px-1">
        <CalendarDays
          className={cn("w-3.5 h-3.5", variant === "pill" ? "text-accent" : "text-zinc-500")}
          aria-hidden="true"
        />
        <label className="sr-only" htmlFor="ledger-month-select">
          Month
        </label>
        <select
          id="ledger-month-select"
          value={period.month}
          onChange={(e) => onChange({ ...period, month: Number(e.target.value) })}
          className={cn(
            "bg-transparent text-sm font-black focus:outline-none cursor-pointer",
            variant === "pill" ? "text-zinc-50 tracking-tight" : "text-zinc-300",
          )}
        >
          {MONTHS.map((name, i) => (
            <option key={i} value={i} className="bg-zinc-900">
              {name}
            </option>
          ))}
        </select>
        <label className="sr-only" htmlFor="ledger-year-select">
          Year
        </label>
        <select
          id="ledger-year-select"
          value={period.year}
          onChange={(e) => onChange({ ...period, year: Number(e.target.value) })}
          className="bg-transparent text-sm font-black text-zinc-50 focus:outline-none cursor-pointer"
        >
          {Array.from({ length: 6 }, (_, i) => new Date().getFullYear() - 3 + i).map((y) => (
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
          className="px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-accent hover:bg-accent/10 rounded-lg transition-colors"
        >
          Today
        </button>
      )}
    </div>
  );
}
