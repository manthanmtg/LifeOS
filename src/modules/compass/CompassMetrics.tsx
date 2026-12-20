"use client";
import { memo } from "react";
import { ArrowUpRight, CalendarDays, Clock3, Flag } from "lucide-react";
import { cn } from "@/lib/utils";
import { signals, type Scope } from "./board";
import type { CompassTask } from "./types";

const Bearing = memo(function Bearing() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 430 162"
      className="pointer-events-none absolute inset-y-0 right-0 h-full text-(--ink-chart) opacity-20 @3xl:opacity-100"
      fill="none"
    >
      <g stroke="currentColor" opacity=".2">
        {Array.from({ length: 17 }, (_, i) => (
          <path
            key={i}
            transform={"translate(" + i * 11 + " " + i * 4 + ")"}
            d="M0 196C8 24 128 188 188 70S330 45 430 -98"
          />
        ))}
      </g>
      <g transform="translate(313 81)">
        {[49, 64, 77, 95].map((r) => (
          <circle
            key={r}
            r={r}
            stroke="currentColor"
            opacity={r === 64 ? 0.5 : 0.18}
          />
        ))}
        {Array.from({ length: 48 }, (_, i) => (
          <path
            key={i}
            d={i % 6 ? "M0 -61v4" : "M0 -61v10"}
            transform={"rotate(" + i * 7.5 + ")"}
            stroke="currentColor"
            opacity={i % 6 ? 0.46 : 1}
          />
        ))}
        <g transform="rotate(34)">
          <path d="M0 -58L12 0H-12Z" fill="currentColor" />
          <path d="M0 -58V0H-12Z" fill="var(--ink-text)" />
          <path d="M0 58L12 0H-12Z" fill="currentColor" opacity=".35" />
          <path d="M0 58V0H12Z" fill="currentColor" opacity=".42" />
          <circle
            r="6"
            fill="var(--ink-panel)"
            stroke="var(--ink-text)"
            strokeWidth="2"
          />
        </g>
      </g>
    </svg>
  );
});
export default function CompassMetrics({
  tasks,
  today,
  scope,
  choose,
}: {
  tasks: CompassTask[];
  today: string;
  scope: Scope;
  choose: (value: Scope) => void;
}) {
  const states = tasks.map((t) => signals(t, today));
  const done = states.filter((s) => s.done).length;
  const percent = tasks.length ? Math.round((done * 100) / tasks.length) : 0;
  const tiles = [
    ["attention", "Attention", Flag, states.filter((s) => s.attention).length],
    ["overdue", "Overdue", Clock3, states.filter((s) => s.overdue).length],
    [
      "today",
      "Due today",
      CalendarDays,
      states.filter((s) => s.date === today).length,
    ],
  ] as const;
  return (
    <div className="relative isolate overflow-hidden rounded-2xl bg-(--ink-panel) text-(--ink-text)">
      <Bearing />
      <div className="relative flex flex-col gap-3 p-4 @2xl:flex-row @2xl:items-center @2xl:gap-6 @2xl:p-6 @3xl:mr-40 @5xl:mr-56">
        <div className="flex items-center gap-4 @2xl:flex-1">
          <div className="relative grid size-[4.25rem] shrink-0 place-items-center text-lg font-semibold tracking-tight @2xl:size-20">
            <svg
              viewBox="0 0 80 80"
              className="absolute inset-0 size-full -rotate-90"
              fill="none"
              aria-hidden="true"
            >
              <circle
                cx="40"
                cy="40"
                r="36"
                stroke="currentColor"
                strokeOpacity=".13"
                strokeWidth="5"
              />
              <circle
                cx="40"
                cy="40"
                r="36"
                pathLength="100"
                stroke="var(--ink-chart)"
                strokeDasharray={percent + " 100"}
                strokeLinecap={percent ? "round" : "butt"}
                strokeWidth="5"
              />
            </svg>
            {percent}%
          </div>
          <div>
            <p className="text-lg font-semibold tracking-tight">Completion</p>
            <p className="text-sm text-(--ink-text)/75">
              {done} of {tasks.length} done
            </p>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-1 @2xl:w-[60%] @2xl:gap-3">
          {tiles.map(([key, title, Icon, count]) => (
            <button
              key={key}
              aria-pressed={scope === key}
              onClick={() => choose(scope === key ? "all" : key)}
              className={cn(
                "group relative flex min-w-0 flex-col gap-1 rounded-xl border px-2 py-2 text-left hover:bg-(--ink-text)/15 @lg:px-4 @2xl:py-3",
                scope === key
                  ? "border-(--ink-chart) bg-(--ink-chart)/15"
                  : "border-(--ink-text)/10 bg-(--ink-text)/5",
              )}
            >
              <span className="flex items-center gap-2 text-2xl font-semibold tabular-nums">
                <Icon className="size-4 text-(--ink-chart)" />
                {count}
              </span>
              <span className="whitespace-nowrap text-xs text-(--ink-text)/85 @3xl:text-sm">
                {title}
              </span>
              <ArrowUpRight className="absolute right-2 top-2 hidden size-4 opacity-60 @4xl:block" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
