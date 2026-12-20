import { distance } from "@/lib/dashboard/period";
import { dueDay } from "@/lib/dashboard/reminders";
import { addMonths, capitalize, formatFrequency } from "./helpers";
import {
  PRIORITIES,
  type MaintenanceTask,
  type MaintenancePayload,
  type Category,
  type HistoryEntry,
} from "./types";

export const categoryName = (value: Category) =>
  value === "hvac" ? "HVAC" : capitalize(value);
export const cadence = (p: MaintenancePayload) =>
  p.is_recurring
    ? p.frequency_months
      ? formatFrequency(p.frequency_months)
      : "Interval missing"
    : "One-time";
export const todayKey = () => new Date().toLocaleDateString("sv-SE");
const dateFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
export function dateLabel(value?: string) {
  const day = dueDay(value);
  return day ? dateFormat.format(new Date(day)) : "No date";
}
export function money(amount: number, currency: string) {
  return amount.toLocaleString("en-IN", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}
export function nextDate(from: string, interval?: number) {
  if (!from || !interval || !Number.isInteger(interval) || interval < 1) return;
  try {
    return dueDay(addMonths(from, interval));
  } catch {
    return undefined;
  }
}
export function logCompletion(
  p: MaintenancePayload,
  entry: HistoryEntry,
): MaintenancePayload {
  const next = p.is_recurring
    ? nextDate(entry.completed_at, p.frequency_months)
    : undefined;
  return {
    ...p,
    last_completed: entry.completed_at,
    next_due: next ? new Date(next).toISOString() : undefined,
    history: [...p.history, entry],
    status: p.is_recurring ? "upcoming" : "completed",
  };
}
export const statuses = {
  all: "All tasks",
  now: "Due now",
  overdue: "Overdue",
  today: "Due today",
  soon: "Next 30 days",
  upcoming: "Upcoming",
  unscheduled: "Unscheduled",
  muted: "Reminders off",
  completed: "Completed",
  skipped: "Skipped",
};
export type Filter = keyof typeof statuses;
export const defaultFilters = {
  query: "",
  category: "",
  priority: "",
  status: "all" as Filter,
  day: "",
  history: false,
};
export type Filters = typeof defaultFilters;
const order = {
  overdue: 0,
  today: 1,
  upcoming: 2,
  unscheduled: 3,
  muted: 4,
  completed: 5,
  skipped: 6,
};

export function schedule(tasks: MaintenanceTask[], today: string) {
  const dates = new Map<string, number>();
  let monthCount = 0,
    overdue = 0,
    dueToday = 0,
    soon = 0;
  const rows = tasks
    .map((task) => {
      const p = task.payload;
      const day = dueDay(p.next_due);
      const remaining = day ? distance(today, day) : null;
      const closed = p.status === "completed" || p.status === "skipped";
      const status =
        p.status === "completed" || p.status === "skipped"
          ? p.status
          : p.reminder_enabled === false
            ? "muted"
            : remaining === null
              ? "unscheduled"
              : remaining < 0
                ? "overdue"
                : remaining === 0
                  ? "today"
                  : "upcoming";
      const scheduled = !!day && !closed && p.reminder_enabled !== false;
      if (scheduled) dates.set(day, (dates.get(day) ?? 0) + 1);
      if (status === "overdue") overdue++;
      if (status === "today") dueToday++;
      const withinMonth =
        scheduled && remaining !== null && remaining >= 0 && remaining <= 30;
      if (withinMonth) soon++;
      for (const entry of p.history) {
        const completed = dueDay(entry.completed_at);
        if (
          completed &&
          completed.slice(0, 7) === today.slice(0, 7) &&
          completed <= today
        )
          monthCount++;
      }
      const search = [p.name, p.description, p.category, p.notes, ...p.tags]
        .join(" ")
        .toLowerCase();
      return {
        task,
        closed,
        day,
        remaining,
        status,
        withinMonth,
        scheduled,
        search,
      } as const;
    })
    .sort(
      (a, b) =>
        order[a.status] - order[b.status] ||
        (a.day ?? "~").localeCompare(b.day ?? "~") ||
        PRIORITIES.indexOf(a.task.payload.priority) -
          PRIORITIES.indexOf(b.task.payload.priority) ||
        a.task.payload.name.localeCompare(b.task.payload.name),
    );
  return { rows, dates, monthCount, overdue, dueToday, soon };
}
export type Schedule = ReturnType<typeof schedule>;
export type Row = Schedule["rows"][number];

export function filterTasks(rows: Row[], filters: Filters) {
  const { status, query, category, priority, day, history } = filters;
  const term = query.toLowerCase().trim();
  return rows.filter((row) => {
    const p = row.task.payload;
    if (
      (category && p.category !== category) ||
      (priority && p.priority !== priority)
    )
      return false;
    if (history) return true;
    if (day && (!row.scheduled || row.day !== day)) return false;
    return (
      row.search.includes(term) &&
      (status === "all" ||
        row.status === status ||
        (status === "now" &&
          (row.status === "overdue" || row.status === "today")) ||
        (status === "soon" && row.withinMonth))
    );
  });
}
export type Action =
  | { kind: "new" }
  | { kind: "edit" | "complete" | "delete" | "details"; task: MaintenanceTask };
export type Open = (action: Action) => void;
