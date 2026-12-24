"use client";

import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Route,
  Timer,
  Check,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Workout } from "./model";
import type { FitnessRecord } from "./records";
import { formatFitnessDate, localFitnessDate } from "./history";
import { shiftDate, trainingWeek } from "./progress";
import styles from "./TrainingWeek.module.css";

function shortDate(date: string) {
  return new Date(date + "T00:00:00Z").toLocaleDateString(undefined, {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
  });
}

export function TrainingWeek({
  workouts,
  logDay,
}: {
  workouts: FitnessRecord<Workout>[];
  logDay: (date: string) => void;
}) {
  const today = localFitnessDate();
  const [offset, setOffset] = useState(0);
  const { start, end, count, minutes, distance, days } = trainingWeek(
    workouts,
    shiftDate(today, offset * 7),
  );
  const stats = [
    {
      label: "Workouts",
      value: count,
      Icon: Dumbbell,
      color: "text-(--ink-chart)",
    },
    {
      label: "Active time",
      value: minutes,
      unit: "min",
      Icon: Timer,
      color: "text-(--series-third)",
    },
    {
      label: "Distance",
      value: distance,
      unit: "km",
      Icon: Route,
      color: "text-(--ink-chart)",
    },
  ];
  const arrow =
    "grid size-9 place-items-center rounded-full bg-current/10 transition-colors hover:bg-current/20 disabled:opacity-35";
  return (
    <section
      className={cn(
        styles.banner,
        "overflow-hidden rounded-[22px] p-4 shadow-sm @lg:p-6 @3xl:px-8 @3xl:py-7",
      )}
      aria-label="Weekly activity"
    >
      <div className="@[39rem]:max-w-[min(52cqw,28rem)]">
        <div className="flex flex-wrap items-center gap-2 @lg:gap-3">
          <h2 className="text-sm font-semibold tracking-tight @[19rem]:text-lg @lg:text-xl">
            {offset === 0 ? (
              "This week"
            ) : (
              <button
                className="underline underline-offset-4"
                onClick={() => setOffset(0)}
              >
                Today
              </button>
            )}
          </h2>
          <span
            aria-live="polite"
            className="text-xs text-current/80 @3xl:text-sm"
          >
            {start.slice(0, 4) === end.slice(0, 4) ? (
              <>
                {shortDate(start)} – {shortDate(end)}
                {start.slice(0, 4) !== today.slice(0, 4) &&
                  ", " + start.slice(0, 4)}
              </>
            ) : (
              <>
                {formatFitnessDate(start)} – {formatFitnessDate(end)}
              </>
            )}
          </span>
          <div className="flex gap-1">
            <button
              aria-label="Previous week"
              className={arrow}
              onClick={() => setOffset(offset - 1)}
            >
              <ChevronLeft size={17} />
            </button>
            <button
              aria-label="Next week"
              className={arrow}
              disabled={offset === 0}
              onClick={() => setOffset(offset + 1)}
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </div>
        <dl className="my-6 flex flex-wrap gap-y-3 @lg:my-7">
          {stats.map(({ label, value, unit, Icon, color }) => (
            <div
              key={label}
              className="grow border-current/20 px-2 first:pl-0 last:pr-0 not-first:border-l @3xl:px-5"
            >
              <dt className="flex items-center gap-1.5 text-xs font-medium text-current/90 @3xl:text-sm">
                <Icon
                  className={cn(color, "hidden @[19rem]:block")}
                  size={16}
                />
                {label}
              </dt>
              <dd className="mt-1.5 text-2xl @[19rem]:text-3xl font-semibold leading-tight tracking-tight tabular-nums @3xl:text-4xl">
                {value}
                {unit && (
                  <span className="ml-1 text-sm @[19rem]:text-base font-medium tracking-normal text-current/75">
                    {unit}
                  </span>
                )}
              </dd>
            </div>
          ))}
        </dl>
        <div className="grid grid-cols-7 gap-1 @lg:gap-2">
          {days.map(({ date, sessions }, index) => {
            const current = date === today;
            const label =
              formatFitnessDate(date) +
              (sessions.length ? " · " + sessions.join(", ") : "");
            return (
              <button
                key={date}
                title={"Log workout · " + label}
                aria-label={"Log workout · " + label}
                aria-current={current ? "date" : undefined}
                disabled={date > today}
                onClick={() => logDay(date)}
                className={cn(
                  "relative flex flex-col items-center gap-0.5 rounded-lg border py-2 @[19rem]:rounded-xl transition-colors",
                  current
                    ? "border-transparent bg-(--ink-text) text-(--ink-panel) hover:bg-(--ink-chart)"
                    : "bg-current/5 border-current/15 enabled:hover:bg-current/20 disabled:opacity-70",
                  sessions.length > 0 &&
                    !current &&
                    "border-(--ink-chart)/50 bg-(--ink-chart)/15",
                )}
              >
                <span className="text-xs font-medium">
                  {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][index]}
                </span>
                <span className="font-semibold">{Number(date.slice(-2))}</span>
                {sessions.length > 0 && (
                  <Check
                    strokeWidth={3}
                    className="absolute -top-1.5 -right-0.5 rounded-full bg-(--ink-chart) p-0.5 text-(--ink-panel)"
                    size={15}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
