import type { Reminder } from "@/lib/schemas";
import { distance, shift } from "@/lib/dashboard/period";

export type Item = { _id: string; payload: Reminder };

const pad = (value: number) => String(value).padStart(2, "0");

export function localDay(date: Date) {
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
  ].join("-");
}

export function localTime(date: Date) {
  return pad(date.getHours()) + ":" + pad(date.getMinutes());
}

export function timeLabel(date: Date) {
  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function dayLabel(day: string, today: string) {
  if (day === today) return "Today";
  if (day === shift(today, 1)) return "Tomorrow";
  return new Date(day + "T12:00").toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: day.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric",
  });
}

export function inMinutes(now: Date, minutes: number) {
  // Round up in UTC, including during the repeated hour at the end of DST.
  return new Date((Math.ceil(now.getTime() / 60000) + minutes) * 60000);
}

export function snoozeReminder(payload: Reminder, date: Date): Reminder {
  return {
    ...payload,
    original_due_at: payload.original_due_at ?? payload.due_at,
    due_at: date.toISOString(),
  };
}

export function tomorrowMorning(now: Date) {
  return new Date(shift(localDay(now), 1) + "T09:00");
}

export function toggleComplete(payload: Reminder, now: Date): Reminder {
  if (payload.completed_at) return { ...payload, completed_at: null };
  if (payload.repeat === "none")
    return { ...payload, completed_at: now.toISOString() };

  // Advance the original local schedule, skipping missed occurrences without
  // carrying a temporary snooze (or a DST offset change) into the next one.
  const original = new Date(payload.original_due_at ?? payload.due_at);
  const interval = payload.repeat === "daily" ? 1 : 7;
  const elapsed = distance(localDay(original), localDay(now));
  const steps = Math.max(1, Math.floor(elapsed / interval));
  const next = new Date(original);
  next.setDate(original.getDate() + steps * interval);
  if (next <= now) next.setDate(next.getDate() + interval);
  return { ...payload, due_at: next.toISOString(), original_due_at: null };
}
