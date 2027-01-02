import { shift } from "@/lib/dashboard/period";
import type { CalendarEvent } from "@/lib/schemas";
import { localDay, localTime } from "@/modules/reminders/schedule";
import { taskDay } from "@/modules/todo/tasks";

export type EventRecord = { _id: string; payload: CalendarEvent };
export type Entry = {
  id: string;
  title: string;
  date: string;
  last: string;
  time: string | null;
} & (
  | { source: "Events"; event: EventRecord }
  | { source: "Tasks" }
  | { source: "Reminders" }
);
export type Source = Entry["source"];

export function monthStart(day: string, offset = 0) {
  const date = new Date(day.slice(0, 8) + "01");
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 10);
}

export function monthDays(day: string) {
  const first = monthStart(day);
  const last = new Date(first);
  const leading = (last.getUTCDay() + 6) % 7;
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  const weeks = Math.ceil((leading + last.getUTCDate()) / 7);
  // Omit spillover days outside the four-digit year range.
  return Array.from({ length: weeks * 7 }, (_, i) =>
    shift(first, i - leading),
  ).filter((date) => /^\d{4}-/.test(date));
}

const dayFormatters = new Map<string, Intl.DateTimeFormat>();
const MAX_FORMATTERS = 32;

function getDayFormatter(options: Intl.DateTimeFormatOptions) {
  const key = JSON.stringify(
    Object.entries(options)
      .filter(([name, value]) => name !== "timeZone" && value !== undefined)
      .sort(([a], [b]) => a.localeCompare(b)),
  );
  const cached = dayFormatters.get(key);
  if (cached) return cached;
  const formatter = new Intl.DateTimeFormat("en-GB", {
    ...options,
    timeZone: "UTC",
  });
  if (dayFormatters.size < MAX_FORMATTERS) {
    dayFormatters.set(key, formatter);
  }
  return formatter;
}

export function formatDay(day: string, options: Intl.DateTimeFormatOptions) {
  return getDayFormatter(options).format(new Date(day));
}

export function eventEntry(record: EventRecord): Entry {
  const { title, date, end_date, start } = record.payload;
  return {
    id: record._id,
    source: "Events",
    title,
    date,
    last: end_date,
    time: start,
    event: record,
  };
}

export function taskEntry({
  _id,
  payload,
}: {
  _id: string;
  payload: { title: string; due_date: string };
}): Entry[] {
  const date = taskDay(payload.due_date);
  if (!date) return [];
  return [
    {
      id: _id,
      source: "Tasks",
      title: payload.title,
      date,
      last: date,
      time: null,
    },
  ];
}

export function reminderEntry({
  _id,
  payload,
}: {
  _id: string;
  payload: { title: string; due_at: string };
}): Entry {
  const due = new Date(payload.due_at);
  const date = localDay(due);
  return {
    id: _id,
    source: "Reminders",
    title: payload.title,
    date,
    last: date,
    time: localTime(due),
  };
}

export function byDate(a: Entry, b: Entry) {
  return (
    a.date.localeCompare(b.date) ||
    (a.time ?? "").localeCompare(b.time ?? "") ||
    a.title.localeCompare(b.title)
  );
}

// Only expand spans within the visible weeks, even for very long events.
export function groupDays(days: string[], entries: Entry[]) {
  const groups = new Map(days.map((day) => [day, [] as Entry[]]));
  for (const item of entries) {
    if (item.last < days[0] || item.date > days[days.length - 1]) continue;
    for (const day of days) {
      if (day >= item.date && day <= item.last) groups.get(day)!.push(item);
    }
  }
  return groups;
}

export function timeRange(item: Entry, day: string) {
  if (item.source === "Tasks") return "Task due";
  if (item.source === "Reminders") return item.time;
  const { start, end } = item.event.payload;
  if (!start) return "All day";
  if (item.date === item.last) return start + " – " + end;
  if (day === item.date) return "From " + start;
  if (day === item.last) return "Until " + end;
  return "All day";
}
