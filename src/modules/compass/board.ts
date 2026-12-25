import type { CompassTask } from "./types";
import { dueDay } from "@/lib/dashboard/reminders";
import { shift } from "@/lib/dashboard/period";
import { cn } from "@/lib/utils";

export type Payload = CompassTask["payload"];
export type Status = Payload["status"];
export const columns = [
  { id: "backlog", title: "Backlog", color: "text-zinc-400" },
  { id: "in_progress", title: "In Progress", color: "text-accent" },
  { id: "review", title: "Review", color: "text-warning" },
  { id: "done", title: "Done", color: "text-success" },
] as const;
export const priorities = [
  ["p1", "Urgent"],
  ["p2", "High"],
  ["p3", "Normal"],
  ["p4", "Low"],
  ["p5", "Backburner"],
] as const;
export type Scope = "all" | "attention" | "focus" | "today" | "overdue";
export const todayKey = () => new Date().toLocaleDateString("sv-SE");
const formatDay = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
export function signals(task: CompassTask, today: string) {
  const { status, priority, target_date } = task.payload;
  const done = status === "done";
  const date = done ? undefined : dueDay(target_date);
  const overdue = !!date && date < today;
  const idle =
    status === "in_progress" &&
    (task.updated_at || task.created_at).slice(0, 10) < shift(today, -7);
  const attention =
    !done &&
    (priority === "p1" ||
      status === "review" ||
      overdue ||
      date === today ||
      idle);
  const formattedDate =
    date &&
    formatDay.format(new Date(date)) +
      (date.slice(0, 4) !== today.slice(0, 4) ? " " + date.slice(0, 4) : "");
  const due =
    date &&
    (overdue
      ? "Overdue · " + formattedDate
      : date === today
        ? "Today"
        : date === shift(today, 1)
          ? "Tomorrow"
          : formattedDate);
  return { date, due, overdue, idle, attention, done };
}
export const initialFilters = {
  query: "",
  priority: "",
  tag: "",
  sort: "default",
};
export function selectTasks(
  tasks: CompassTask[],
  scope: Scope,
  filters: typeof initialFilters,
  today: string,
) {
  const term = filters.query.trim().toLowerCase();
  const highlighted = new Set<string>();
  return tasks
    .filter((task) => {
      const p = task.payload;
      if (
        (filters.priority && filters.priority !== p.priority) ||
        (filters.tag && !p.category_tags.includes(filters.tag))
      )
        return false;
      if (
        term &&
        ![
          p.title,
          p.description,
          ...p.category_tags,
          ...p.checklist.map((c) => c.text),
        ]
          .join(" ")
          .toLowerCase()
          .includes(term)
      )
        return false;
      const state = signals(task, today);
      if (state.attention) highlighted.add(task._id);
      switch (scope) {
        case "attention":
          return state.attention;
        case "focus":
          return p.status === "in_progress";
        case "overdue":
          return state.overdue;
        case "today":
          return state.date === today;
        default:
          return true;
      }
    })
    .sort((a, b) => {
      const latest = (b.updated_at || b.created_at).localeCompare(
        a.updated_at || a.created_at,
      );
      if (filters.sort === "updated") return latest;
      const priority = a.payload.priority.localeCompare(b.payload.priority);
      const left = a.payload.target_date,
        right = b.payload.target_date;
      const deadline =
        left && right
          ? left.localeCompare(right)
          : Number(!!right) - Number(!!left);
      if (filters.sort === "date") return deadline || priority || latest;
      if (filters.sort === "priority") return priority || deadline || latest;
      if (a.payload.status === "done" || b.payload.status === "done") {
        return (
          Number(a.payload.status === "done") -
            Number(b.payload.status === "done") || latest
        );
      }
      return (
        Number(highlighted.has(b._id)) - Number(highlighted.has(a._id)) ||
        deadline ||
        priority ||
        latest
      );
    });
}

export const button =
  "inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium text-zinc-200 hover:bg-zinc-800/70 disabled:opacity-45";
export const primary = cn(button, "bg-zinc-50 text-zinc-950 hover:bg-zinc-200");
export const field =
  "min-h-11 min-w-0 w-full rounded-xl border border-zinc-800 bg-(--surface) px-3 text-base text-zinc-50 placeholder:text-zinc-400 focus:border-accent sm:text-sm";
export const panel =
  "border border-zinc-800 bg-(--surface) rounded-2xl shadow-(--elevation)";
export const label =
  "grid min-w-0 content-start gap-1.5 text-sm font-medium text-zinc-300";
export async function updateTask(task: CompassTask, payload: Payload) {
  const res = await fetch("/api/content/" + task._id, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ payload }),
  });
  if (!res.ok || !(await res.json()).data?.success)
    throw new Error("Couldn’t save this task.");
  return { ...task, payload, updated_at: new Date().toISOString() };
}
