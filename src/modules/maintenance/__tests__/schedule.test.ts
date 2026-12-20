import { describe, it, expect } from "vitest";
import { EMPTY_FORM } from "../constants";
import {
  defaultFilters,
  filterTasks,
  schedule,
  logCompletion,
} from "../schedule";
import type { MaintenancePayload } from "../types";
const today = "2026-12-20";
function task(name: string, overrides: Partial<MaintenancePayload> = {}) {
  return {
    _id: name,
    payload: { ...EMPTY_FORM, name, ...overrides },
    created_at: today,
    updated_at: today,
  };
}
describe("Maintenance schedule", () => {
  it("keeps muted, closed and unscheduled work out of all date shortcuts", () => {
    const past = "2026-12-18";
    const data = schedule(
      [
        task("Muted", { next_due: past, reminder_enabled: false }),
        task("Closed", { next_due: today, status: "completed" }),
        task("Skipped", { next_due: today, status: "skipped" }),
        task("To schedule"),
        task("Overdue", { next_due: past }),
        task("Later", { next_due: "2027-01-20" }),
        task("Today", { next_due: today + "T00:00:00.000Z" }),
        task("Day 30", { next_due: "2027-01-19" }),
      ],
      today,
    );
    expect(data).toMatchObject({ overdue: 1, dueToday: 1, soon: 2 });
    expect(data.dates.get(today)).toBe(1);
    expect(data.dates.get(past)).toBe(1);
    expect(data.rows.map((r) => r.status)).toEqual([
      "overdue",
      "today",
      "upcoming",
      "upcoming",
      "unscheduled",
      "muted",
      "completed",
      "skipped",
    ]);
    expect(
      filterTasks(data.rows, { ...defaultFilters, status: "soon" }).map(
        (r) => r.task._id,
      ),
    ).toEqual(["Today", "Day 30"]);
    expect(
      filterTasks(data.rows, { ...defaultFilters, day: past }).map(
        (r) => r.task._id,
      ),
    ).toEqual(["Overdue"]);
  });
  it("advances from actual service dates while retaining prior service records and reminder preferences", () => {
    const old = { id: "older", completed_at: "2026-11-18T00:00:00.000Z" };
    const p = task("Pump", {
      history: [old],
      next_due: "2026-12-01",
      frequency_months: 2,
      reminder_enabled: false,
    }).payload;
    const entry = {
      id: "new",
      completed_at: "2026-12-19T00:00:00.000Z",
      vendor: "Plumber",
      cost: 0,
    };
    const updated = logCompletion(p, entry);
    expect(updated).toMatchObject({
      history: [old, entry],
      status: "upcoming",
      next_due: "2027-02-19T00:00:00.000Z",
      reminder_enabled: false,
    });
    expect(p.history).toEqual([old]);
    expect(schedule([task("Pump", updated)], today).monthCount).toBe(1);
    expect(logCompletion({ ...p, is_recurring: false }, entry)).toMatchObject({
      status: "completed",
      next_due: undefined,
    });
    expect(
      logCompletion({ ...p, frequency_months: undefined }, entry).next_due,
    ).toBeUndefined();
  });
});
