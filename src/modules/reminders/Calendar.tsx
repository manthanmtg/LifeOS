"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { localDay } from "./schedule";

export default function Calendar({
  today,
  selected,
  counts,
  select,
}: {
  today: string;
  selected: string;
  counts: Map<string, number>;
  select: (day: string) => void;
}) {
  const [month, setMonth] = useState(
    () => new Date((selected || today).slice(0, 7) + "-01T12:00"),
  );
  function move(offset: number) {
    setMonth(new Date(month.getFullYear(), month.getMonth() + offset, 1));
  }
  const length = new Date(
    month.getFullYear(),
    month.getMonth() + 1,
    0,
  ).getDate();
  return (
    <section
      aria-label="Reminder calendar"
      className="rounded-3xl border border-zinc-800 bg-zinc-900/45 p-3"
    >
      <div className="flex items-center justify-between pl-2 mb-2">
        <h2 className="font-semibold text-zinc-100">
          {month.toLocaleDateString(undefined, {
            month: "long",
            year: "numeric",
          })}
        </h2>
        <div className="flex">
          <button
            aria-label="Previous month"
            className="grid size-11 place-items-center rounded-full hover:bg-zinc-800"
            onClick={() => move(-1)}
          >
            <ChevronLeft size={17} />
          </button>
          <button
            aria-label="Next month"
            className="grid size-11 place-items-center rounded-full hover:bg-zinc-800"
            onClick={() => move(1)}
          >
            <ChevronRight size={17} />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 text-center text-sm">
        {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => (
          <span
            key={d}
            aria-hidden="true"
            className="text-zinc-400 text-xs mb-2"
          >
            {d}
          </span>
        ))}
        {Array.from({ length }, (_, i) => {
          const date = new Date(month.getFullYear(), month.getMonth(), i + 1);
          const key = localDay(date);
          const count = counts.get(key) ?? 0;
          return (
            <button
              key={key}
              aria-label={
                date.toLocaleDateString(undefined, { dateStyle: "long" }) +
                ", " +
                count +
                " pending"
              }
              aria-pressed={selected === key}
              aria-current={key === today ? "date" : undefined}
              style={
                i === 0
                  ? { gridColumnStart: ((month.getDay() + 6) % 7) + 1 }
                  : undefined
              }
              onClick={() => select(selected === key ? "" : key)}
              className="grid h-11 place-items-center group"
            >
              <span
                className={cn(
                  "relative grid size-9 place-items-center rounded-full transition-colors",
                  selected === key
                    ? "bg-accent font-semibold text-zinc-950"
                    : key === today
                      ? "text-accent font-semibold ring-1 ring-inset ring-accent"
                      : "text-zinc-300 group-hover:bg-zinc-800",
                )}
              >
                {i + 1}
                {count > 0 && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute bottom-0.5 size-1 rounded-full",
                      selected === key ? "bg-zinc-950" : "bg-accent",
                    )}
                  />
                )}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
