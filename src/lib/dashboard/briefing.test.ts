import { expect, it } from "vitest";
import { summarize } from "./briefing";
import { period } from "./period";
import { DashboardSettingsSchema } from "./settings";
import { defaults, ordered } from "@/components/dashboard/views";

const today = "2026-04-20",
  range = period({ from: "2026-04-01", to: today });
const run = (items: Parameters<typeof summarize>[0]) =>
  summarize(items, today, range, "Asia/Kolkata");
const base = { created_at: "2026-03-31T21:00:00Z", _id: "x" };
it("prioritizes overdue renewals and keeps future and completed tasks out of the queue", () => {
  const result = run([
    { ...base, module_type: "idea", payload: { status: "raw" } },
    {
      ...base,
      module_type: "recurring_expense",
      payload: { is_active: true, next_renewal_date: "2026-04-10" },
    },
    {
      ...base,
      module_type: "recurring_expense",
      payload: { is_active: true, next_renewal_date: "2026-04-08" },
    },
    {
      ...base,
      module_type: "recurring_expense",
      payload: { is_active: false, next_renewal_date: "2026-04-05" },
    },
    {
      ...base,
      module_type: "todo",
      payload: { completed: true, completed_at: "2026-04-11" },
    },
    {
      ...base,
      module_type: "todo",
      payload: { title: "Tomorrow", due_date: "2026-04-20T20:00:00Z" },
    },
    {
      ...base,
      module_type: "todo",
      payload: { title: "Today", due_date: "2026-04-20" },
    },
    {
      ...base,
      module_type: "maintenance_task",
      payload: { status: "skipped", next_due: "2026-04-01" },
    },
  ]);
  expect(result.overdue).toBe(2);
  expect(result.queue.map((i) => i.title)).toEqual([
    "Review 2 renewals",
    "Today",
    "Review 1 idea",
  ]);
  expect(result.agenda.map((i) => i.title)).toEqual(["Tomorrow"]);
  expect(result.activity).toMatchObject({ tasks: 1, ideas: 1 });
  expect(result.bins[0]).toBe(1);
});
it("omits muted past and upcoming renewals from the briefing", () => {
  const result = run(
    ["2026-04-10", "2026-04-20", "2026-04-21"].flatMap((next_renewal_date) =>
      [
        { enable_reminders: false },
        { enable_reminders: true, notifications: { enabled: false } },
      ].map((prefs) => ({
        ...base,
        module_type: "recurring_expense" as const,
        payload: { is_active: true, next_renewal_date, ...prefs },
      })),
    ),
  );
  expect(result.overdue).toBe(0);
  expect(result.queue).toEqual([]);
  expect(result.agenda).toEqual([]);
});
it("preserves every pending task and excludes out-of-period workouts and habits", () => {
  const result = run([
    ...Array.from({ length: 30 }, (_, i) => ({
      ...base,
      _id: String(i),
      module_type: "todo" as const,
      payload: { title: String(i) },
    })),
    {
      ...base,
      module_type: "fitness_workout",
      payload: { date: "2026-04-11", duration_minutes: 30 },
    },
    {
      ...base,
      module_type: "fitness_workout",
      payload: { date: "2026-03-11", duration_minutes: 90 },
    },
    {
      ...base,
      module_type: "habit",
      payload: {
        completions: [
          { date: "2026-04-11", count: 2 },
          { date: "2025-01-01", count: 4 },
        ],
      },
    },
  ]);
  expect(result.pending).toBe(30);
  expect(result.queue).toHaveLength(30);
  expect(result.activity).toMatchObject({
    workouts: 1,
    minutes: 30,
    habits: 2,
  });
  expect(result.bins[10]).toBe(3);
});
it("validates saved layouts and reconciles mobile ordering", () => {
  const settings = defaults(["expenses", "todo"]);
  const v = settings.views[1];
  v.mobile = ["todo", "slides"];
  expect(ordered(v, true)).toEqual(["todo", "expenses"]);
  expect(ordered(v, false)).toEqual(["expenses", "todo"]);
  expect(DashboardSettingsSchema.safeParse(settings).success).toBe(true);
  v.items.push("expenses");
  expect(DashboardSettingsSchema.safeParse(settings).success).toBe(false);
});

it("places open reminders on the local calendar and hides completed ones", () => {
  const reminder = {
    ...base,
    module_type: "reminder" as const,
    payload: {
      title: "Call",
      due_at: "2026-04-20T22:00:00.000Z",
      flagged: true,
    },
  };
  const result = run([
    reminder,
    {
      ...reminder,
      _id: "done",
      payload: { ...reminder.payload, completed_at: base.created_at },
    },
  ]);
  expect(result.agenda).toMatchObject([
    { module: "reminders", title: "Call", date: "2026-04-21", priority: true },
  ]);
  expect(result.queue).toEqual([]);
});
