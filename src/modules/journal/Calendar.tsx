"use client";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { displayDate, localDate } from "./library";
import { tool } from "./presentation";
import type { Preview } from "./model";

type Props = {
  today: string;
  month: string;
  day: string;
  rows: Preview[];
  showMonth: (value: string) => void;
  selectDay: (date: string) => void;
};

export default function Calendar({
  today,
  month,
  day,
  rows,
  showMonth,
  selectDay,
}: Props) {
  const first = new Date(month + "-01T12:00:00");
  const dateAt = (offset: number, index = 1) => {
    const date = new Date(first);
    date.setMonth(date.getMonth() + offset, index);
    return date;
  };
  const months = [
    ...new Set([
      month,
      today.slice(0, 7),
      ...rows.map((r) => r.payload.date.slice(0, 7)),
    ]),
  ]
    .sort()
    .reverse();
  const entries = rows.filter((r) => r.payload.date.slice(0, 7) === month);
  const days = new Set(entries.map((r) => r.payload.date));
  return (
    <section
      aria-label="Journal calendar"
      className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-3 sm:p-4"
    >
      <div className="flex items-center justify-between pl-2">
        <h2 className="relative flex min-h-11 items-center gap-1 font-semibold focus-within:ring-2 focus-within:ring-accent">
          {displayDate(month + "-01", { month: "long", year: "numeric" })}
          {months.length > 1 && (
            <>
              <ChevronDown size={16} />
              <select
                aria-label="Jump to month"
                className="absolute inset-0 w-full cursor-pointer opacity-0"
                value={month}
                onChange={(e) => showMonth(e.target.value)}
              >
                {months.map((m) => (
                  <option key={m} value={m}>
                    {displayDate(m + "-01", { month: "long", year: "numeric" })}
                  </option>
                ))}
              </select>
            </>
          )}
        </h2>
        <div className="flex">
          <button
            className={tool}
            disabled={month === "0001-01"}
            aria-label="Previous month"
            onClick={() => showMonth(localDate(dateAt(-1)).slice(0, 7))}
          >
            <ChevronLeft size={18} />
          </button>
          <button
            className={tool}
            disabled={month === "9999-12"}
            aria-label="Next month"
            onClick={() => showMonth(localDate(dateAt(1)).slice(0, 7))}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 text-center text-sm tabular-nums">
        {[
          ["Mo", "Monday"],
          ["Tu", "Tuesday"],
          ["We", "Wednesday"],
          ["Th", "Thursday"],
          ["Fr", "Friday"],
          ["Sa", "Saturday"],
          ["Su", "Sunday"],
        ].map(([short, full]) => (
          <abbr
            className="py-2 text-xs text-zinc-400 no-underline"
            title={full}
            key={full}
          >
            {short}
          </abbr>
        ))}
        {Array.from({ length: dateAt(1, 0).getDate() }, (_, i) => {
          const date = localDate(dateAt(0, i + 1));
          return (
            <button
              key={date}
              style={
                i === 0
                  ? { gridColumnStart: ((first.getDay() + 6) % 7) + 1 }
                  : undefined
              }
              aria-label={
                displayDate(date) + (days.has(date) ? ", has entries" : "")
              }
              aria-current={today === date ? "date" : undefined}
              aria-pressed={day === date}
              onClick={() => selectDay(day === date ? "" : date)}
              className="group flex h-11 items-center justify-center"
            >
              <span
                className={cn(
                  "relative flex size-9 items-center justify-center rounded-full transition-colors",
                  day === date
                    ? "bg-accent font-semibold text-zinc-950"
                    : "group-hover:bg-zinc-800",
                  today === date &&
                    day !== date &&
                    "bg-accent/15 font-semibold text-accent ring-1 ring-accent/60",
                )}
              >
                {i + 1}
                {days.has(date) && (
                  <span
                    className={cn(
                      "absolute bottom-0.5 size-1 rounded-full",
                      day === date ? "bg-zinc-950" : "bg-accent",
                    )}
                  />
                )}
              </span>
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-zinc-800 px-2 pt-2 text-sm text-zinc-400">
        <span>
          {entries.length} {entries.length === 1 ? "entry" : "entries"} ·{" "}
          {days.size} {days.size === 1 ? "day" : "days"}
        </span>
        <button
          className="min-h-11 font-medium text-accent hover:underline"
          onClick={() => selectDay(today)}
        >
          Today
        </button>
      </div>
    </section>
  );
}
