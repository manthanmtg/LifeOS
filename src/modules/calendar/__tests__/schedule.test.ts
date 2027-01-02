import { describe, expect, it, vi } from "vitest";
import { CalendarEventSchema } from "@/lib/schemas";
import {
  byDate,
  eventEntry,
  formatDay,
  groupDays,
  monthDays,
  monthStart,
  reminderEntry,
  taskEntry,
  timeRange,
} from "../schedule";

const trip = {
  title: "Trip",
  date: "2028-02-28",
  end_date: "2028-03-01",
  start: "21:30",
  end: "07:00",
};
describe("Calendar", () => {
  it("uses full Monday to Sunday weeks across leap days and year boundaries", () => {
    const days = monthDays("2028-02-29");
    expect(days[0]).toBe("2028-01-31");
    expect(days).toContain("2028-02-29");
    expect(days.at(-1)).toBe("2028-03-05");
    expect(monthDays("2026-08-17")).toHaveLength(42);
    expect(monthDays("9999-12-31").at(-1)).toBe("9999-12-31");
    expect(monthStart("2026-12-31", 1)).toBe("2027-01-01");
    expect(monthStart("2027-01-31", -1)).toBe("2026-12-01");
  });

  it("accepts overnight and all-day events and rejects invalid or incomplete ranges", () => {
    expect(CalendarEventSchema.safeParse(trip).success).toBe(true);
    expect(
      CalendarEventSchema.safeParse({ ...trip, start: null, end: null })
        .success,
    ).toBe(true);
    for (const patch of [
      { end_date: trip.date },
      { start: null },
      { end: null },
      { start: "24:00" },
      { end_date: "2028-02-27" },
      { date: "2028-02-30" },
      { title: "  " },
    ])
      expect(CalendarEventSchema.safeParse({ ...trip, ...patch }).success).toBe(
        false,
      );
  });

  it("clips events to the grid and labels the first, middle and last days", () => {
    const event = eventEntry({
      _id: "1",
      payload: CalendarEventSchema.parse(trip),
    });
    const groups = groupDays(monthDays(trip.end_date), [event]);
    expect(
      [...groups].filter(([, items]) => items.length).map(([day]) => day),
    ).toEqual(["2028-02-28", "2028-02-29", "2028-03-01"]);
    expect(timeRange(event, trip.date)).toBe("From 21:30");
    expect(timeRange(event, "2028-02-29")).toBe("All day");
    expect(timeRange(event, trip.end_date)).toBe("Until 07:00");
    expect(groupDays(["2028-02-29"], [event]).size).toBe(1);
  });

  it("keeps date-only task deadlines and sorts local reminder times with timed events", () => {
    const [task] = taskEntry({
      _id: "2",
      payload: { title: "Pack", due_date: "2028-02-28T00:00:00.000Z" },
    });
    const reminder = reminderEntry({
      _id: "3",
      payload: {
        title: "Check in",
        due_at: new Date(2028, 1, 28, 10, 15).toISOString(),
      },
    });
    const event = eventEntry({
      _id: "1",
      payload: CalendarEventSchema.parse(trip),
    });
    expect(task.date).toBe(trip.date);
    expect(reminder.time).toBe("10:15");
    expect([event, task, reminder].sort(byDate)).toEqual([
      task,
      reminder,
      event,
    ]);
  });

  it("formats days in UTC and reuses cached Intl.DateTimeFormat instances", () => {
    const OriginalDateTimeFormat = Intl.DateTimeFormat;
    const spy = vi
      .spyOn(Intl, "DateTimeFormat")
      .mockImplementation(function (locales, options) {
        return new OriginalDateTimeFormat(locales, options);
      });
    try {
      expect(formatDay("2028-02-29", { month: "long", day: "numeric" })).toBe(
        "29 February",
      );
      expect(formatDay("2028-03-01", { day: "numeric", month: "long" })).toBe(
        "1 March",
      );
      expect(
        formatDay("2028-03-01", {
          day: "numeric",
          month: "long",
          timeZone: "America/New_York",
        }),
      ).toBe("1 March");
      expect(spy).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
  });
});
