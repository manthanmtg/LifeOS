import { z } from "zod";
import {
  addDaysToCalendarDate,
  getCalendarDateInTimezone,
  resolveLocalDateTimeToUtc,
  validateIanaTimezone,
} from "@/lib/notifications/time";

export const scheduleSchema = z.strictObject({
  enabled: z.boolean(),
  destination: z.string().max(100),
  frequency: z.enum(["daily", "weekly", "monthly"]),
  weekday: z.int().min(0).max(6),
  day: z.int().min(1).max(31),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  timezone: z.string().max(100).refine(validateIanaTimezone),
  silent: z.boolean(),
});
export type Schedule = z.infer<typeof scheduleSchema>;
export const defaults: Schedule = {
  enabled: false,
  destination: "",
  frequency: "weekly",
  weekday: 0,
  day: 1,
  time: "02:00",
  timezone: "UTC",
  silent: true,
};

export function nextBackup(s: Schedule, after: Date) {
  const [hour, minute] = s.time.split(":").map(Number);
  const today = getCalendarDateInTimezone(after, s.timezone);
  for (let i = 0; i <= 31; i++) {
    const date = addDaysToCalendarDate(today, i);
    const d = new Date(date);
    if (s.frequency === "weekly" && d.getUTCDay() !== s.weekday) continue;
    if (s.frequency === "monthly") {
      const last = new Date(
        Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
      ).getUTCDate();
      if (d.getUTCDate() !== Math.min(s.day, last)) continue;
    }
    const at = resolveLocalDateTimeToUtc(date, hour, s.timezone, minute);
    if (at > after) return at;
  }
  throw new Error("No upcoming backup time");
}

export type Run = {
  at: string;
  trigger: "manual" | "scheduled";
  channel: string;
  status: "sent" | "failed" | "uncertain" | "retrying";
  message: string;
  bytes?: number;
  records?: number;
};
export type Overview = {
  schedule: Schedule;
  revision: string;
  channels: { id: string; label: string }[];
  globalEnabled: boolean;
  nextAt?: string;
  lastSent?: Run;
  history: Run[];
  busy: boolean;
  interrupted: boolean;
  workerEnabled: boolean;
};
