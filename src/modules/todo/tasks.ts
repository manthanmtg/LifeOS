import { shift } from "@/lib/dashboard/period";
import { dueDay } from "@/lib/dashboard/reminders";
import type { TodoDocument } from "./types";

export const filters = {
  todo: "Active",
  today: "Today",
  overdue: "Overdue",
  high: "High priority",
  done: "Done",
};
export type Filter = keyof typeof filters;
export type Sort = "recent" | "due_date" | "priority";
export const priorities = { high: "High", medium: "Medium", low: "Low" };
const rank = { high: 0, medium: 1, low: 2 };

const local = new Intl.DateTimeFormat("sv-SE", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export const todayKey = () => local.format(new Date());
// Like the dashboard, keep midnight UTC deadlines on their original calendar day.
// Other timestamps (including dashboard quick capture) represent local instants.
export function taskDay(value?: string) {
  if (!value || !dueDay(value)) return;
  return value.endsWith("T00:00:00.000Z") || value.length === 10
    ? value.slice(0, 10)
    : local.format(new Date(value));
}
const formatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
export function dateLabel(day: string, today: string) {
  if (day === today) return "Today";
  if (day === shift(today, 1)) return "Tomorrow";
  return (
    formatter.format(new Date(day)) +
    (day.slice(0, 4) === today.slice(0, 4) ? "" : " " + day.slice(0, 4))
  );
}
export function indexTasks(todos: TodoDocument[], today: string) {
  const counts = { todo: 0, done: 0, today: 0, overdue: 0, high: 0 };
  const rows = todos.map((todo) => {
    const p = todo.payload;
    const day = taskDay(p.due_date);
    const priority = p.priority ?? "medium";
    const match = {
      todo: !p.completed,
      done: p.completed,
      today: !p.completed && day === today,
      overdue: !p.completed && !!day && day < today,
      high: !p.completed && priority === "high",
    };
    for (const key of Object.keys(counts) as Filter[])
      if (match[key]) counts[key]++;
    const search = [p.title, p.notes].join(" ").toLowerCase();
    return { todo, match, day, priority, search };
  });
  return { counts, rows };
}
type Indexed = ReturnType<typeof indexTasks>["rows"];
export function selectTasks(
  rows: Indexed,
  filter: Filter,
  query: string,
  sort: Sort,
  groupByDay = true,
) {
  const term = query.trim().toLowerCase();
  const visible = rows
    .filter((r) => r.match[filter] && r.search.includes(term))
    .sort((a, b) => {
      if (filter === "done")
        return (
          Date.parse(b.todo.payload.completed_at || b.todo.updated_at) -
          Date.parse(a.todo.payload.completed_at || a.todo.updated_at)
        );
      const due =
        a.day && b.day
          ? a.day.localeCompare(b.day)
          : Number(!a.day) - Number(!b.day);
      const priority = rank[a.priority] - rank[b.priority];
      const recent =
        Date.parse(b.todo.created_at) - Date.parse(a.todo.created_at);
      return sort === "due_date"
        ? due || priority || recent
        : sort === "priority"
          ? priority || due || recent
          : recent;
    });
  const groups = new Map<string, TodoDocument[]>();
  for (const { todo, day, match } of visible) {
    const key =
      groupByDay && sort === "due_date" && filter === "todo"
        ? match.overdue
          ? "Overdue"
          : match.today
            ? "Today"
            : day
              ? "Upcoming"
              : "No date"
        : "";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(todo);
  }
  return { groups: Array.from(groups), total: visible.length };
}
