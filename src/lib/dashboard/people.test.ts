import { describe, expect, it } from "vitest";
import { contactDates } from "./people";
import { normalizePeopleSettings } from "@/lib/notifications/people-preferences";

const settings = normalizePeopleSettings({
  birthdayNotifications: {
    default: {
      enabled: true,
      rules: [{ event: "birthday", offsets_days: [0] }],
    },
  },
  contactNotifications: {
    default: {
      enabled: true,
      rules: [
        { event: "contact_reminder", offsets_days: [0], cadence_days: 10 },
      ],
    },
  },
});

describe("contactDates", () => {
  it("returns no dates for an empty person", () => {
    expect(contactDates({}, "2026-12-01", settings)).toEqual({
      last: undefined,
      birthday: undefined,
      contact: undefined,
    });
  });

  it("uses the latest interaction and schedules the contact reminder", () => {
    expect(
      contactDates(
        {
          last_contacted: "2026-11-01",
          interactions: [{ date: "2026-11-05" }, { date: "2026-11-03" }],
        },
        "2026-12-01",
        settings,
      ),
    ).toMatchObject({
      last: "2026-11-05",
      contact: "2026-11-15",
    });
  });

  it("includes a birthday today and rolls past birthdays into the next year", () => {
    expect(
      contactDates({ birthday: "1990-12-01" }, "2026-12-01", settings).birthday,
    ).toBe("2026-12-01");
    expect(
      contactDates({ birthday: "1990-01-02" }, "2026-12-20", settings).birthday,
    ).toBe("2027-01-02");
  });

  it("excludes birthdays beyond the thirty-day window", () => {
    expect(
      contactDates({ birthday: "1990-02-01" }, "2026-12-01", settings).birthday,
    ).toBeUndefined();
  });

  it("ignores malformed birthdays", () => {
    expect(
      contactDates({ birthday: "not-a-date" }, "2026-12-01", settings).birthday,
    ).toBeUndefined();
  });

  it("respects disabled default notifications", () => {
    expect(
      contactDates(
        { birthday: "1990-12-01", last_contacted: "2026-11-01" },
        "2026-12-01",
      ),
    ).toEqual({
      last: "2026-11-01",
      birthday: undefined,
      contact: undefined,
    });
  });
});
