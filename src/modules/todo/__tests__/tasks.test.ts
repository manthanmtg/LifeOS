import { describe, it, expect } from "vitest";
import { TodoSchema } from "@/lib/schemas";
import { indexTasks, selectTasks, taskDay } from "../tasks";
import type { TodoDocument, TodoPayload } from "../types";
function task(title: string, payload: Partial<TodoPayload> = {}): TodoDocument {
  return {
    _id: title,
    created_at: "2026-12-10",
    updated_at: "2026-12-10",
    module_type: "todo",
    is_public: false,
    payload: { title, completed: false, ...payload },
  };
}
describe("Task list", () => {
  it("preserves web priorities, rejects invalid values and accepts older tasks", () => {
    expect(
      TodoSchema.parse({ title: "Check", priority: "high" }).priority,
    ).toBe("high");
    expect(
      TodoSchema.safeParse({ title: "Check", priority: "urgent" }).success,
    ).toBe(false);
    expect(TodoSchema.parse({ title: "Check" }).priority).toBeUndefined();
  });
  it("orders dates before unscheduled work and excludes completed tasks from attention filters", () => {
    const due_date = "2026-12-20T00:00:00.000Z";
    const older = "2026-12-19T00:00:00.000Z";
    const { counts, rows } = indexTasks(
      [
        task("Unscheduled"),
        task("Done", { completed: true, due_date: older, priority: "high" }),
        task("Next", { due_date: "2026-12-21T00:00:00.000Z" }),
        task("Today", { due_date, priority: "high", notes: "Book return" }),
        task("Late", { due_date: older }),
      ],
      "2026-12-20",
    );
    expect(counts).toEqual({ todo: 4, overdue: 1, high: 1, today: 1, done: 1 });
    expect(
      selectTasks(rows, "todo", "", "due_date").groups.map(([label]) => label),
    ).toEqual(["Overdue", "Today", "Upcoming", "No date"]);
    expect(selectTasks(rows, "todo", "RETURN", "priority").total).toBe(1);
    expect(taskDay(due_date)).toBe("2026-12-20");
  });
});
