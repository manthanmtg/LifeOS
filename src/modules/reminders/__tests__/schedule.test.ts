import { describe, expect, it } from "vitest";
import { ReminderSchema } from "@/lib/schemas";
import { toggleComplete } from "../schedule";

const at = (date: string) => new Date(date + "T09:30:00");
const base = {
  title: " Water plants ",
  due_at: at("2026-12-01").toISOString(),
};

describe("reminders", () => {
  it("validates the title and timestamp and defaults to private, one-time scheduling", () => {
    expect(ReminderSchema.safeParse({ ...base, title: " " }).success).toBe(
      false,
    );
    expect(
      ReminderSchema.safeParse({ ...base, due_at: "2026-12-01" }).success,
    ).toBe(false);
    expect(ReminderSchema.parse(base)).toMatchObject({
      title: "Water plants",
      notify: false,
      repeat: "none",
      completed_at: null,
    });
  });
  it("completes and reopens a one-time reminder", () => {
    const reminder = ReminderSchema.parse(base);
    const now = at("2026-12-02");
    const done = toggleComplete(reminder, now);
    expect(done.completed_at).toBe(now.toISOString());
    expect(toggleComplete(done, now)).toEqual(reminder);
  });
  it("skips missed weeks and preserves the original weekday and time after a snooze", () => {
    const reminder = ReminderSchema.parse({
      ...base,
      repeat: "weekly",
      original_due_at: base.due_at,
      due_at: new Date("2026-12-02T13:45").toISOString(),
    });
    expect(toggleComplete(reminder, at("2026-12-22"))).toMatchObject({
      due_at: at("2026-12-29").toISOString(),
      original_due_at: null,
      completed_at: null,
    });
  });
  it("advances one day even when checked off early", () => {
    const reminder = ReminderSchema.parse({ ...base, repeat: "daily" });
    expect(toggleComplete(reminder, at("2026-11-30")).due_at).toBe(
      at("2026-12-02").toISOString(),
    );
  });
});
