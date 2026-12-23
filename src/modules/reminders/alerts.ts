import type { Reminder } from "@/lib/schemas";

export const MAX_ALERT_MINUTES = 7 * 24 * 60;
export const MAX_ALERT_TIMES = 10;

export function duration(minutes: number) {
  if (minutes % 1440 === 0) {
    const days = minutes / 1440;
    return days + (days === 1 ? " day" : " days");
  }
  if (minutes % 60 === 0) {
    const hours = minutes / 60;
    return hours + (hours === 1 ? " hour" : " hours");
  }
  return minutes + " min";
}

export function alertSummary(reminder: Reminder) {
  const offsets = reminder.alert_offsets_minutes ?? [0];
  const before = offsets.filter(Boolean).sort((a, b) => b - a);
  return [
    ...(reminder.original_due_at
      ? ["At snoozed time"]
      : [
          before.length && before.map(duration).join(", ") + " before",
          offsets.includes(0) && "At due time",
        ]),
    reminder.repeat_alert_minutes &&
      "Every " + duration(reminder.repeat_alert_minutes) + " until done",
  ]
    .filter(Boolean)
    .join(" · ");
}
