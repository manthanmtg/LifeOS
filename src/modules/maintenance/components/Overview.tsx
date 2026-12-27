"use client";
import { useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { shift } from "@/lib/dashboard/period";
import { cn } from "@/lib/utils";
import { dateLabel, type Schedule, type Filter } from "../schedule";
import { panel, iconButton } from "./MaintenanceUI";

function Blueprint() {
  return (
    <svg
      viewBox="0 0 260 184"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinejoin="round"
      strokeLinecap="round"
      className="pointer-events-none absolute right-0 bottom-0 h-full w-[48%] text-(--ink-chart)"
    >
      <g opacity=".38" strokeDasharray="3 5">
        <path d="M12 126 138 177 253 128 M42 149 236 65 M129 158V8 M31 115V65 M226 119V46 M4 90 216 3 M62 7 253 82" />
      </g>
      <path
        fill="currentColor"
        fillOpacity=".065"
        d="m31 120 98 41 97-42V71L178 58 71 14 31 78Z"
      />
      <path
        d="m22 74 107 44 49-60-107-44Z"
        fill="currentColor"
        fillOpacity=".13"
      />
      <path d="m178 58 56 15-107-44-56-15m-40 64v42l98 41 97-42V71m-97 47v43M23 79l106 44 49-60 55 15M144 154v-39l63-27v39M144 122l63-27M144 129l63-27m-63 34 63-27m-63 34 63-27" />
      <path d="M43 103V89l19 8v14Zm9-10v14m27 31v-34l21 9v34M94 128v3m75-46 13-6v11l-13 6ZM69 134l-12 5 29 12 12-5M18 131l107 44m-107-40v-8m107 52v-8m14 4 96-42m0-4v8m-96 34v8" />
      <g opacity=".5">
        <path d="m34 79 49-60M46 84l49-60M58 89l49-60M70 94l49-60M82 99l49-60M94 104l49-60m-37 65 49-60m-37 65 49-60" />
      </g>
    </svg>
  );
}

const weekday = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  timeZone: "UTC",
});
export default function Overview({
  data,
  today,
  day,
  show,
}: {
  data: Schedule;
  today: string;
  day: string;
  show: (filter: Filter, day?: string) => void;
}) {
  const [offset, move] = useState(0);
  const week = Array.from({ length: 7 }, (_, i) => shift(today, i + offset));
  const count = data.overdue + data.dueToday;
  const later = data.rows.filter(
    ({ scheduled, remaining }) =>
      scheduled && remaining !== null && remaining > 0 && remaining <= 6,
  ).length;
  return (
    <div className="grid gap-3 sm:gap-4 @4xl:grid-cols-[1fr_1.16fr]">
      <section className="relative isolate flex min-h-36 sm:min-h-44 flex-col justify-between overflow-hidden rounded-2xl bg-(--ink-panel) p-4 text-(--ink-text) sm:p-6">
        <div className="absolute inset-0 -z-10 opacity-10 [background-image:linear-gradient(var(--ink-chart)_1px,transparent_1px),linear-gradient(90deg,var(--ink-chart)_1px,transparent_1px)] [background-size:20px_20px] [mask-image:linear-gradient(90deg,transparent,black)]" />
        <Blueprint />
        <div>
          <h2 className="text-sm font-medium text-(--ink-text)/80">Due now</h2>
          <button
            onClick={() => show("now")}
            className="group flex min-h-12 items-baseline gap-2 text-4xl font-semibold tracking-tight tabular-nums"
          >
            {count}
            <span className="text-base font-normal">
              {count === 1 ? "task" : "tasks"}
            </span>
            <ArrowUpRight className="size-5 self-center text-(--ink-chart) transition-transform group-hover:scale-110" />
          </button>
          <p className="mb-2 text-sm font-medium text-(--ink-text)/90">
            {later} due over the next 6 days
          </p>
        </div>
        <div className="flex gap-4 text-xs text-(--ink-text)/80 sm:gap-6">
          {(
            [
              ["overdue", "Overdue", data.overdue],
              ["today", "Today", data.dueToday],
            ] as const
          ).map(([value, label, total]) => (
            <button
              key={value}
              className="min-h-11 text-left hover:underline"
              onClick={() => show(value)}
            >
              {label}
              <span className="mt-1 block text-lg font-semibold text-(--ink-text)">
                {total}
              </span>
            </button>
          ))}
        </div>
      </section>
      <section className={cn(panel, "px-2.5 pt-2 pb-1 sm:px-4")}>
        <div className="flex items-center justify-between gap-1 pl-1">
          <h2 className="text-sm font-semibold">
            {dateLabel(week[0]).split(" ").slice(0, 2).join(" ")} –{" "}
            {dateLabel(week[6])}
          </h2>
          <div className="flex items-center">
            {offset !== 0 && (
              <button
                className="min-h-11 px-1 text-xs font-medium"
                onClick={() => move(0)}
              >
                Today
              </button>
            )}
            <button
              className={iconButton}
              aria-label="Previous week"
              onClick={() => move(offset - 7)}
            >
              <ChevronLeft className="size-4" />
            </button>
            <button
              className={iconButton}
              aria-label="Next week"
              onClick={() => move(offset + 7)}
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-0.5 sm:gap-1.5">
          {week.map((d) => {
            const total = data.dates.get(d) ?? 0;
            return (
              <button
                key={d}
                aria-pressed={day === d}
                aria-current={today === d ? "date" : undefined}
                aria-label={dateLabel(d) + ", " + total + " due"}
                className={cn(
                  "grid min-h-16 sm:min-h-[76px] place-items-center rounded-xl py-1.5 text-xs font-medium tabular-nums hover:bg-accent/10",
                  d === today
                    ? "bg-accent/10 text-zinc-50 ring-1 ring-accent/40"
                    : "text-zinc-300",
                  day === d && "bg-zinc-50 text-zinc-950 hover:bg-zinc-50",
                )}
                onClick={() => show("all", d === day ? "" : d)}
              >
                {weekday.format(new Date(d))}
                <span
                  className={cn(
                    "text-base font-semibold",
                    day !== d && "text-zinc-50",
                  )}
                >
                  {Number(d.slice(-2))}
                </span>
                <span className="flex h-2 items-center gap-0.5">
                  {Array.from({ length: Math.min(total, 3) }, (_, i) => (
                    <span key={i} className="size-1.5 rounded-full bg-accent" />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
        <button
          className="mt-1 flex min-h-11 w-full items-center justify-between border-t border-zinc-800 px-1 text-sm hover:underline"
          onClick={() => show("soon")}
        >
          Next 30 days
          <span className="flex items-center gap-2 font-medium">
            {data.soon} due <ArrowUpRight className="size-4" />
          </span>
        </button>
      </section>
    </div>
  );
}
