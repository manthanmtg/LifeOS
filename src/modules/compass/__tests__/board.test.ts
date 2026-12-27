import { describe, it, expect } from "vitest";
import { signals, selectTasks, initialFilters, type Payload } from "../board";
import type { CompassTask } from "../types";
const today = "2026-12-20";
function task(id: string, patch: Partial<Payload>): CompassTask {
  return {
    _id: id,
    created_at: "2026-11-01",
    updated_at: "2026-12-12",
    payload: {
      title: id,
      priority: "p3",
      status: "backlog",
      comments: [],
      links: [],
      checklist: [],
      category_tags: [],
      ...patch,
    },
  };
}
const overdue = task("late", {
  priority: "p1",
  status: "in_progress",
  target_date: "2026-12-19T00:00:00.000Z",
});
const done = task("finished", {
  priority: "p1",
  status: "done",
  target_date: "2026-12-18T00:00:00.000Z",
});
const due = task("due", { target_date: today + "T00:00:00.000Z" });
const review = task("review", {
  status: "review",
  target_date: "2026-12-24T00:00:00.000Z",
});
const idle = task("idle", { status: "in_progress" });
const items = [done, review, idle, due, overdue, task("idea", {})];
describe("Compass board", () => {
  it("counts each open alert once and removes completed deadlines and P1 tasks", () => {
    expect(selectTasks(items, "attention", initialFilters, today)).toEqual([
      overdue,
      due,
      review,
      idle,
    ]);
    expect(selectTasks(items, "overdue", initialFilters, today)).toEqual([
      overdue,
    ]);
    expect(selectTasks(items, "today", initialFilters, today)).toEqual([due]);
    expect(signals(done, today)).toMatchObject({
      attention: false,
      due: undefined,
      overdue: false,
      idle: false,
    });
    expect(signals(task("critical", { priority: "p1" }), today).attention).toBe(
      true,
    );
  });
  it("keeps calendar deadlines intact and sorts undated work last", () => {
    expect(signals(due, "2026-12-19").due).toBe("Tomorrow");
    expect(signals(due, today).due).toBe("Today");
    expect(signals(due, "2026-12-21").overdue).toBe(true);
    expect(selectTasks(items, "focus", initialFilters, today)).toEqual([
      overdue,
      idle,
    ]);
    expect(items[0]).toBe(done);
  });
  it("includes the year for deadlines outside the current year", () => {
    const old = task("old", { target_date: "2025-12-19T00:00:00.000Z" });
    const future = task("future", { target_date: "2027-01-02T00:00:00.000Z" });
    expect(signals(old, today).due).toBe("Overdue · 19 Dec 2025");
    expect(signals(overdue, today).due).toBe("Overdue · 19 Dec");
    expect(signals(future, today).due).toBe("2 Jan 2027");
  });
  it("combines checklist search with priority and tag filters", () => {
    const row = task("kitchen", {
      category_tags: ["House"],
      checklist: [
        { id: "step", text: "Inspect windows", completed: false, comments: [] },
      ],
    });
    const filters = {
      ...initialFilters,
      query: " WINDOWS ",
      tag: "House",
      priority: "p3",
    };
    expect(selectTasks([row, ...items], "all", filters, today)).toEqual([row]);
    expect(
      selectTasks(
        [row, ...items],
        "all",
        { ...filters, priority: "p1" },
        today,
      ),
    ).toEqual([]);
  });
  it("does not match search text across separate fields", () => {
    const row = task("Plan", {
      description: "garden",
      category_tags: ["home"],
    });
    const search = (query: string) =>
      selectTasks([row], "all", { ...initialFilters, query }, today);
    expect(search("plan garden")).toEqual([]);
    expect(search("garden home")).toEqual([]);
    expect(search("GARDEN")).toEqual([row]);
  });
});
