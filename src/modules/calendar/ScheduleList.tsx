"use client";

import Link from "@/components/shell/AdminNavigation";
import {
  ArrowUpRight,
  Bell,
  CalendarDays,
  CheckSquare,
  ChevronRight,
  MapPin,
  Plus,
} from "lucide-react";
import { cn } from "@/lib/utils";
import DayLandscape from "./DayLandscape";
import { formatDay, timeRange, type Entry, type EventRecord } from "./schedule";

export const sources = {
  Events: {
    icon: CalendarDays,
    dot: "bg-accent",
    tint: "bg-accent/15",
    color: "text-accent",
  },
  Tasks: {
    icon: CheckSquare,
    dot: "bg-success",
    tint: "bg-success/12",
    color: "text-success",
  },
  Reminders: {
    icon: Bell,
    dot: "bg-warning",
    tint: "bg-warning/12",
    color: "text-warning",
  },
};

type Edit = (event?: EventRecord) => void;

export function ScheduleList({
  items,
  day,
  edit,
}: {
  items: Entry[];
  day: string;
  edit: Edit;
}) {
  return (
    <ul className="divide-y divide-zinc-800/70">
      {items.map((item) => {
        const { icon: Icon, tint, color } = sources[item.source];
        const event = item.source === "Events" ? item.event : undefined;
        const location = event?.payload.location;
        const row = (
          <>
            <span
              className={cn(
                "grid size-8 shrink-0 place-items-center rounded-lg",
                tint,
                color,
              )}
            >
              <Icon size={16} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-zinc-100 [overflow-wrap:anywhere]">
                {item.title}
              </span>
              <span className="mt-1 block text-xs text-zinc-400">
                {timeRange(item, day)}
                {item.source === "Reminders" ? " · Reminder" : ""}
              </span>
              {location && (
                <span className="mt-1 flex items-center gap-1 text-xs text-zinc-400">
                  <MapPin size={12} className="shrink-0" />
                  <span className="truncate">{location}</span>
                </span>
              )}
            </span>
            {event ? (
              <ChevronRight size={15} className="text-zinc-500" />
            ) : (
              <ArrowUpRight size={15} className="text-zinc-500" />
            )}
          </>
        );
        const style =
          "flex items-center gap-3 rounded-xl px-2 py-3 text-left w-full transition-colors hover:bg-zinc-800/40";
        return (
          <li key={item.id}>
            {event ? (
              <button className={style} onClick={() => edit(event)}>
                {row}
              </button>
            ) : (
              <Link
                className={style}
                href={
                  item.source === "Tasks" ? "/admin/todo" : "/admin/reminders"
                }
              >
                {row}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function DayPanel({
  day,
  today,
  items,
  next,
  select,
  edit,
}: {
  day: string;
  today: string;
  items: Entry[];
  next: Entry[];
  select: (date: string) => void;
  edit: Edit;
}) {
  return (
    <aside className="min-w-0 overflow-hidden @xl:@max-4xl:grid @xl:@max-4xl:grid-cols-2 @xl:@max-4xl:items-start rounded-2xl border border-zinc-800 bg-zinc-900/40">
      <div className="min-w-0">
        <div className="relative h-40 bg-zinc-950">
          <DayLandscape />
          <h2 className="relative px-5 pt-4 font-medium" aria-live="polite">
            <span className="block text-xs font-semibold uppercase tracking-[0.1em] text-zinc-300">
              {day === today ? "Today · " : ""}
              {formatDay(day, { weekday: day === today ? "short" : "long" })}
            </span>
            <span className="mt-1 flex items-baseline gap-2">
              <span className="text-[2.75rem] leading-none font-semibold tracking-tighter">
                {Number(day.slice(-2))}
              </span>
              <span className="text-base tracking-tight">
                {formatDay(day, { month: "long" })}
              </span>
            </span>
          </h2>
        </div>
        <div className="px-4 pb-4">
          <div className="mt-2 flex items-center justify-between pl-1">
            <h3 className="text-sm font-semibold">
              Schedule{" "}
              <span className="ml-1 text-xs text-zinc-400">{items.length}</span>
            </h3>
            <button
              className="grid size-11 place-items-center rounded-xl text-zinc-300 hover:bg-zinc-800"
              aria-label="Add event on selected day"
              onClick={() => edit()}
            >
              <Plus size={18} />
            </button>
          </div>
          {items.length ? (
            <ScheduleList items={items} day={day} edit={edit} />
          ) : (
            <div className="px-1 py-4 text-sm text-zinc-400">
              Nothing scheduled for this day.
              <button
                className="mt-1 flex min-h-11 items-center gap-1 font-semibold text-zinc-200 hover:underline"
                onClick={() => edit()}
              >
                <Plus size={15} /> Add event
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="min-w-0 px-4 pb-4">
        <div className="border-t border-zinc-800 pt-5 @xl:@max-4xl:border-t-0">
          <h3 className="mb-2 px-1 text-sm font-semibold">Coming up</h3>
          {next.length ? (
            next.map((item) => {
              const { icon: Icon, color } = sources[item.source];
              return (
                <button
                  key={item.id}
                  onClick={() => select(item.date)}
                  className="flex w-full items-center gap-2.5 rounded-xl px-1 py-3 text-left hover:bg-zinc-800/40"
                >
                  <span className="w-10 shrink-0 text-center leading-none">
                    <span className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      {formatDay(item.date, { month: "short" })}
                    </span>
                    <span className="mt-1 block text-lg font-semibold">
                      {Number(item.date.slice(-2))}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1 border-l border-zinc-700 pl-3">
                    <span
                      className="block truncate text-sm font-medium"
                      title={item.title}
                    >
                      {item.title}
                    </span>
                    <span className="mt-1 flex items-center gap-1.5 text-xs text-zinc-400">
                      <Icon size={13} className={color} />
                      {timeRange(item, item.date)}
                      <span className="sr-only">{item.source}</span>
                    </span>
                  </span>
                </button>
              );
            })
          ) : (
            <p className="px-1 py-2 text-sm text-zinc-400">No later plans.</p>
          )}
        </div>
      </div>
    </aside>
  );
}
