import { describe, expect, it } from "vitest";
import { ReminderSchema } from "@/lib/schemas";
import {
  completeReminderInZone,
  inMinutes,
  snoozeReminder,
  toggleComplete,
} from "../schedule";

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
  it("never shortens a snooze and keeps the original schedule through multiple snoozes", () => {
    const reminder = ReminderSchema.parse({
      ...base,
      notify: true,
      repeat: "daily",
      alert_offsets_minutes: [10, 0],
      repeat_alert_minutes: 5,
    });
    const now = new Date("2026-12-01T09:30:40");
    const first = snoozeReminder(reminder, inMinutes(now, 10));
    expect(Date.parse(first.due_at) - now.getTime()).toBeGreaterThanOrEqual(
      600000,
    );
    const second = snoozeReminder(first, inMinutes(now, 30));
    expect(second.original_due_at).toBe(base.due_at);
    expect(toggleComplete(second, new Date(second.due_at))).toEqual({
      ...reminder,
      due_at: at("2026-12-02").toISOString(),
    });
  });
});

it.each([
  { alert_offsets_minutes: [] },
  { alert_offsets_minutes: [-1] },
  { alert_offsets_minutes: [10, 10] },
  { alert_offsets_minutes: [10081] },
  { alert_offsets_minutes: Array.from({ length: 11 }, (_, i) => i) },
  { repeat_alert_minutes: 0 },
  { repeat_alert_minutes: 10081 },
  { repeat_alert_minutes: 1.5 },
  { channel_ids: [] },
  { channel_ids: ["not-an-id"] },
])("rejects invalid alert settings %o", (options) => {
  expect(ReminderSchema.safeParse({ ...base, ...options }).success).toBe(false);
});

describe("calendar recurrence and follow-up alerts are independent", () => {
  it.each([
    ["daily", "2028-02-28", "2028-02-29"],
    ["weekly", "2027-12-29", "2028-01-05"],
  ] as const)(
    "advances %s across calendar boundaries and preserves preferences",
    (repeat, day, next) => {
      const reminder = ReminderSchema.parse({
        ...base,
        due_at: at(day).toISOString(),
        repeat,
        notify: true,
        flagged: true,
        notes: "Private",
        alert_offsets_minutes: [0, 10, 45],
        repeat_alert_minutes: 7,
        channel_ids: ["a".repeat(24)],
      });
      const done = toggleComplete(reminder, at(day));
      expect(done).toEqual({ ...reminder, due_at: at(next).toISOString() });
      expect(
        completeReminderInZone(
          reminder,
          at(day),
          Intl.DateTimeFormat().resolvedOptions().timeZone,
        ),
      ).toEqual(done);
    },
  );

  it.each([
    ["daily", "2026-12-05T09:29:59", "2026-12-05"],
    ["daily", "2026-12-05T09:30:00", "2026-12-06"],
    ["weekly", "2026-12-15T09:29:59", "2026-12-15"],
    ["weekly", "2026-12-15T09:30:00", "2026-12-22"],
  ] as const)(
    "skips missed %s occurrences up to %s, even with alerts disabled",
    (repeat, now, next) => {
      const reminder = ReminderSchema.parse({ ...base, repeat });
      const expected = { ...reminder, due_at: at(next).toISOString() };
      expect(toggleComplete(reminder, new Date(now))).toEqual(expected);
      expect(
        completeReminderInZone(
          reminder,
          new Date(now),
          Intl.DateTimeFormat().resolvedOptions().timeZone,
        ),
      ).toEqual(expected);
    },
  );

  it.each([
    // In a gap advance by its length. During a fold use the earlier instant,
    // matching the browser's Date.setDate for a local calendar recurrence.
    [
      "America/New_York",
      "2026-03-07T07:30:23.456Z",
      "2026-03-08T07:30:23.456Z",
    ],
    ["Europe/Berlin", "2026-10-24T00:30:00.000Z", "2026-10-25T00:30:00.000Z"],
    [
      "America/New_York",
      "2026-10-31T13:00:00.000Z",
      "2026-11-01T14:00:00.000Z",
    ],
    ["Asia/Kathmandu", "2026-12-31T18:30:00.000Z", "2027-01-01T18:30:00.000Z"],
  ])("keeps the local daily schedule for %s from %s", (zone, due_at, next) => {
    const reminder = ReminderSchema.parse({ ...base, due_at, repeat: "daily" });
    expect(
      completeReminderInZone(reminder, new Date(due_at), zone).due_at,
    ).toBe(next);
  });
});
