import { describe, expect, it } from "vitest";
import {
  billingRange,
  calendar,
  distance,
  period,
  preset,
  shift,
} from "./period";

describe("shift", () => {
  it("moves forward, backward, and stays put for zero offset", () => {
    expect(shift("2026-04-20", 5)).toBe("2026-04-25");
    expect(shift("2026-04-20", -5)).toBe("2026-04-15");
    expect(shift("2026-04-20", 0)).toBe("2026-04-20");
  });

  it("crosses month, year, and leap-day boundaries accurately", () => {
    expect(shift("2025-12-31", 1)).toBe("2026-01-01");
    expect(shift("2026-01-01", -1)).toBe("2025-12-31");
    expect(shift("2024-02-28", 1)).toBe("2024-02-29");
    expect(shift("2024-02-29", 1)).toBe("2024-03-01");
    expect(shift("2025-02-28", 1)).toBe("2025-03-01");
  });

  it("advances one civil day across DST transitions", () => {
    expect(shift("2026-03-08", 1)).toBe("2026-03-09");
    expect(shift("2026-11-01", 1)).toBe("2026-11-02");
  });
});

describe("distance", () => {
  it("returns signed day differences between civil dates", () => {
    expect(distance("2026-04-01", "2026-04-20")).toBe(19);
    expect(distance("2026-04-20", "2026-04-01")).toBe(-19);
    expect(distance("2026-04-20", "2026-04-20")).toBe(0);
  });

  it("counts leap days across year boundaries", () => {
    expect(distance("2024-02-01", "2024-03-01")).toBe(29);
    expect(distance("2025-02-01", "2025-03-01")).toBe(28);
    expect(distance("2025-12-25", "2026-01-05")).toBe(11);
  });
});

describe("billingRange", () => {
  it("starts in the current month when startDay is on or before today", () => {
    expect(billingRange("2026-04-20", 10)).toEqual({
      from: "2026-04-10",
      to: "2026-04-20",
    });
    expect(billingRange("2026-04-10", 10)).toEqual({
      from: "2026-04-10",
      to: "2026-04-10",
    });
  });

  it("rolls back to the previous month when startDay is after today", () => {
    expect(billingRange("2026-01-04", 10)).toEqual({
      from: "2025-12-10",
      to: "2026-01-04",
    });
  });

  it("returns the full previous billing cycle when last is true", () => {
    expect(billingRange("2026-04-20", 10, true)).toEqual({
      from: "2026-03-10",
      to: "2026-04-09",
    });
    expect(billingRange("2026-01-04", 10, true)).toEqual({
      from: "2025-11-10",
      to: "2025-12-09",
    });
  });

  it("matches calendar month boundaries when startDay is 1", () => {
    expect(billingRange("2026-04-20", 1)).toEqual({
      from: "2026-04-01",
      to: "2026-04-20",
    });
    expect(billingRange("2026-04-20", 1, true)).toEqual({
      from: "2026-03-01",
      to: "2026-03-31",
    });
  });
});

describe("period", () => {
  it("builds an equal-length rolling previous window by default", () => {
    expect(period({ from: "2026-04-11", to: "2026-04-20" })).toEqual({
      from: "2026-04-11",
      to: "2026-04-20",
      days: 10,
      previous: { from: "2026-04-01", to: "2026-04-10" },
    });
    expect(period({ from: "2026-04-01", to: "2026-04-01" })).toEqual({
      from: "2026-04-01",
      to: "2026-04-01",
      days: 1,
      previous: { from: "2026-03-31", to: "2026-03-31" },
    });
  });

  it("aligns billing periods to the previous month and clamps shorter months", () => {
    expect(period({ from: "2026-03-01", to: "2026-03-31" }, true)).toEqual({
      from: "2026-03-01",
      to: "2026-03-31",
      days: 31,
      previous: { from: "2026-02-01", to: "2026-02-28" },
    });
    expect(period({ from: "2024-03-01", to: "2024-03-31" }, true)).toEqual({
      from: "2024-03-01",
      to: "2024-03-31",
      days: 31,
      previous: { from: "2024-02-01", to: "2024-02-29" },
    });
    expect(period({ from: "2026-04-01", to: "2026-04-15" }, true)).toEqual({
      from: "2026-04-01",
      to: "2026-04-15",
      days: 15,
      previous: { from: "2026-03-01", to: "2026-03-15" },
    });
  });
});

describe("preset", () => {
  it("computes Today, This year, This month, and default ranges", () => {
    expect(preset("Today", "2026-04-20")).toEqual({
      from: "2026-04-20",
      to: "2026-04-20",
    });
    expect(preset("This year", "2026-04-20")).toEqual({
      from: "2026-01-01",
      to: "2026-04-20",
    });
    expect(preset("This month", "2026-04-20")).toEqual({
      from: "2026-04-01",
      to: "2026-04-20",
    });
    expect(preset("Unknown preset", "2026-04-20")).toEqual({
      from: "2026-04-01",
      to: "2026-04-20",
    });
  });

  it("uses Monday-start weeks for This week and Last week", () => {
    // 2026-04-20 is Monday, 2026-04-26 is Sunday
    expect(preset("This week", "2026-04-20")).toEqual({
      from: "2026-04-20",
      to: "2026-04-20",
    });
    expect(preset("This week", "2026-04-26")).toEqual({
      from: "2026-04-20",
      to: "2026-04-26",
    });
    expect(preset("Last week", "2026-01-01")).toEqual({
      from: "2025-12-22",
      to: "2025-12-28",
    });
  });

  it("computes Last month across year boundaries and leap years", () => {
    expect(preset("Last month", "2026-01-15")).toEqual({
      from: "2025-12-01",
      to: "2025-12-31",
    });
    expect(preset("Last month", "2024-03-10")).toEqual({
      from: "2024-02-01",
      to: "2024-02-29",
    });
  });
});

describe("calendar", () => {
  it("returns 10-character civil date strings unchanged", () => {
    const formatKolkata = calendar("Asia/Kolkata");
    expect(formatKolkata("2026-04-01")).toBe("2026-04-01");
  });

  it("formats timestamps and Date objects in the configured timezone", () => {
    const formatKolkata = calendar("Asia/Kolkata");
    const formatNewYork = calendar("America/New_York");
    const instant = new Date("2026-03-31T20:00:00Z");

    expect(formatKolkata("2026-03-31T20:00:00Z")).toBe("2026-04-01");
    expect(formatKolkata(instant)).toBe("2026-04-01");
    expect(formatNewYork(instant)).toBe("2026-03-31");
  });

  it("throws a RangeError for an invalid timezone", () => {
    expect(() => calendar("Invalid/Timezone")).toThrow(RangeError);
  });
});
