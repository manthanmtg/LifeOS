import { fitnessWeek, type WeightReading } from "./history";
import type { Workout } from "./model";
import type { FitnessRecord } from "./records";

export function shiftDate(date: string, days: number) {
  const value = new Date(date + "T00:00:00Z");
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function trainingWeek(workouts: FitnessRecord<Workout>[], date: string) {
  const { start, end } = fitnessWeek(date);
  const days = Array.from({ length: 7 }, (_, index) => ({
    date: shiftDate(start, index),
    sessions: [] as string[],
  }));
  let minutes = 0;
  let distance = 0;
  let count = 0;
  for (const { payload } of workouts) {
    if (payload.date < start || payload.date > end) continue;
    const day = days.find((day) => day.date === payload.date);
    day?.sessions.push(payload.title);
    minutes += payload.duration_minutes ?? 0;
    distance += payload.distance_km ?? 0;
    count++;
  }
  return {
    start,
    end,
    days,
    count,
    minutes: Number(minutes.toFixed(2)),
    distance: Number(distance.toFixed(2)),
  };
}

// History is newest first. Keep the last measurement on each calendar day.
export function weightSeries(
  readings: WeightReading[],
  today: string,
  days?: number,
) {
  const start = days && shiftDate(today, 1 - days);
  const points: { date: number; kg: number }[] = [];
  for (const reading of readings) {
    if (start && reading.date < start) break;
    if (days && reading.date > today) continue;
    const date = Date.parse(reading.date + "T00:00:00Z");
    if (Number.isFinite(date) && date !== points.at(-1)?.date)
      points.push({ date, kg: reading.weight_kg });
  }
  return points.reverse();
}

// Each logged day contributes one value, regardless of its source or how often the user weighed in.
export function weightStats(points: { kg: number }[]) {
  if (!points.length) return;
  let low = points[0].kg,
    high = low,
    total = 0;
  for (const { kg } of points) {
    low = Math.min(low, kg);
    high = Math.max(high, kg);
    total += kg;
  }
  return { low, high, average: Number((total / points.length).toFixed(2)) };
}
