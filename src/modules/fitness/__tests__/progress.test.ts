import { describe, expect, it } from "vitest";
import {
  shiftDate,
  trainingWeek,
  weightSeries,
  weightStats,
} from "../progress";

describe("Fitness progress", () => {
  it("groups multiple workouts by local calendar day across the year boundary", () => {
    const workouts = [
      "2026-12-27",
      "2026-12-28",
      "2026-12-28",
      "2027-01-03",
      "2027-01-04",
    ].map((date, i) => ({
      _id: String(i),
      created_at: date,
      payload: {
        date,
        title: "Run " + i,
        activity: "run" as const,
        ...(i === 2 ? {} : { duration_minutes: 12.5, distance_km: 2.3 }),
      },
    }));
    const week = trainingWeek(workouts, "2027-01-01");
    expect(week).toMatchObject({
      start: "2026-12-28",
      end: "2027-01-03",
      count: 3,
      minutes: 25,
      distance: 4.6,
    });
    expect(week.days[0].sessions).toEqual(["Run 1", "Run 2"]);
    expect(week.days[6].sessions).toEqual(["Run 3"]);
    expect(shiftDate(week.start, -7)).toBe("2026-12-21");
  });
  it("summarizes the chart using one reading per logged day", () => {
    const readings = [
      ["2026-12-09", 93.5],
      ["2026-12-09", 94],
      ["2026-03-15", 91],
    ] as const;
    const history = readings.map(([date, weight_kg], i) => ({
      date,
      weight_kg,
      id: String(i),
      source: "weigh_in" as const,
    }));
    expect(weightStats(weightSeries(history, "2026-12-24"))).toEqual({
      low: 91,
      high: 93.5,
      average: 92.25,
    });
    expect(weightStats(weightSeries(history, "2026-12-24", 30))).toEqual({
      low: 93.5,
      high: 93.5,
      average: 93.5,
    });
    expect(weightStats([])).toBeUndefined();
  });
  it("uses the newest reading per day and includes today in the range", () => {
    const readings = [
      "2024-03-02",
      "2024-03-01",
      "2024-03-01",
      "2024-02-29",
      "2024-02-28",
    ].map((date, i) => ({
      date,
      id: String(i),
      weight_kg: 75 + i,
      source: "weigh_in" as const,
    }));
    expect(
      weightSeries(readings, "2024-03-01", 2).map((point) => point.kg),
    ).toEqual([78, 76]);
    expect(
      weightSeries(readings, "2024-03-01").map((point) => point.kg),
    ).toEqual([79, 78, 76, 75]);
    expect(weightSeries(readings, "2024-12-01", 90)).toEqual([]);
  });
});
