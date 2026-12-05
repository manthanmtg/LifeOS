import { describe, expect, it } from "vitest";
import {
  isValidTimeZone,
  nowZonedInput,
  resolveTimeZone,
  systemTimeZone,
  timeZoneOptions,
  utcToZonedInput,
  zonedDateKey,
  zonedParts,
  zonedTimeToUtc,
} from "../timezone";
import { DEFAULT_EXPENSE_SETTINGS } from "../settings-migration";

describe("systemTimeZone", () => {
  it("returns a valid IANA zone", () => {
    expect(isValidTimeZone(systemTimeZone())).toBe(true);
  });
});

describe("resolveTimeZone", () => {
  it("falls back to the system timezone for empty/invalid overrides", () => {
    expect(resolveTimeZone({ timezone: "" })).toBe(systemTimeZone());
    expect(resolveTimeZone({ timezone: "Mars/Olympus" })).toBe(
      systemTimeZone(),
    );
    expect(
      resolveTimeZone({ timezone: undefined as unknown as string }),
    ).toBe(systemTimeZone());
    expect(resolveTimeZone(DEFAULT_EXPENSE_SETTINGS)).toBe(systemTimeZone());
  });

  it("uses the saved override when valid", () => {
    expect(resolveTimeZone({ timezone: "Asia/Kolkata" })).toBe("Asia/Kolkata");
  });
});

describe("timeZoneOptions", () => {
  it("contains the system timezone and is sorted", () => {
    const options = timeZoneOptions();
    expect(options).toContain(systemTimeZone());
    const sorted = [...options].sort();
    expect(options).toEqual(sorted);
  });
});

describe("zonedTimeToUtc", () => {
  it("interprets wall-clock time in the configured zone", () => {
    // IST is UTC+5:30 year-round.
    expect(zonedTimeToUtc("2026-06-01T09:30", "Asia/Kolkata")).toBe(
      "2026-06-01T04:00:00.000Z",
    );
  });

  it("honors DST offsets for a southern-hemisphere DST zone", () => {
    expect(zonedTimeToUtc("2026-01-15T12:00", "America/New_York")).toBe(
      "2026-01-15T17:00:00.000Z", // EST, UTC-5
    );
    expect(zonedTimeToUtc("2026-07-15T12:00", "America/New_York")).toBe(
      "2026-07-15T16:00:00.000Z", // EDT, UTC-4
    );
  });

  it("round-trips through utcToZonedInput", () => {
    const local = "2026-03-15T18:45";
    const instant = zonedTimeToUtc(local, "Asia/Kolkata");
    expect(utcToZonedInput(instant, "Asia/Kolkata")).toBe(local);
  });

  it("treats the wall clock as UTC when the zone is invalid", () => {
    expect(zonedTimeToUtc("2026-06-01T09:30", "Mars/Olympus")).toBe(
      "2026-06-01T09:30:00.000Z",
    );
  });

  it("maps unparseable input to the epoch", () => {
    expect(zonedTimeToUtc("garbage", "Asia/Kolkata")).toBe(
      "1970-01-01T00:00:00.000Z",
    );
  });
});

describe("zonedParts / zonedDateKey", () => {
  it("reads an instant in the requested zone", () => {
    // 2026-06-30T20:00Z is already July 1 in India.
    expect(zonedParts("2026-06-30T20:00:00.000Z", "Asia/Kolkata")).toEqual({
      year: 2026,
      month: 6,
      day: 1,
      hour: 1,
      minute: 30,
    });
    expect(zonedDateKey("2026-06-30T20:00:00.000Z", "Asia/Kolkata")).toBe(
      "2026-07-01",
    );
    // …but still June 30 in UTC.
    expect(zonedDateKey("2026-06-30T20:00:00.000Z", "UTC")).toBe("2026-06-30");
  });

  it("returns a sentinel for unparseable input", () => {
    expect(zonedParts("not-a-date", "Asia/Kolkata")).toEqual({
      year: 1970,
      month: 0,
      day: 1,
      hour: 0,
      minute: 0,
    });
  });
});

describe("nowZonedInput", () => {
  it("produces a datetime-local string in the requested zone", () => {
    expect(nowZonedInput("UTC")).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  });
});
