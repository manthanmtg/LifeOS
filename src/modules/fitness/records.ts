import type { BcaSummary, Workout } from "./model";

export type FitnessRecord<T> = {
  _id: string;
  payload: T;
  version?: string;
  created_at: string;
};

export function newestFirst<T extends { date: string }>(
  records: FitnessRecord<T>[],
) {
  return [...records].sort(
    (a, b) =>
      b.payload.date.localeCompare(a.payload.date) ||
      b.created_at.localeCompare(a.created_at) ||
      b._id.localeCompare(a._id),
  );
}

export function sameFitnessDevice(first?: string, second?: string) {
  return first?.toLowerCase() === second?.toLowerCase();
}

export function latestBcaMetric(
  reports: FitnessRecord<BcaSummary>[],
  key: "body_fat_percent" | "skeletal_muscle_mass_kg",
) {
  const populated = reports.filter(({ payload }) => payload[key] !== undefined);
  const latest = populated[0]?.payload;
  const device = latest?.device?.toLowerCase();
  const previous = device
    ? populated
        .slice(1)
        .find(({ payload }) => sameFitnessDevice(payload.device, device))
        ?.payload
    : undefined;
  return {
    value: latest?.[key],
    date: latest?.date,
    previous: previous?.[key],
  };
}

export function matchingWorkout(
  record: FitnessRecord<Workout>,
  search: string,
) {
  const query = search.trim().toLowerCase();
  const { title, exercises } = record.payload;
  return (
    title.toLowerCase().includes(query) ||
    (exercises ?? []).some(({ name }) => name.toLowerCase().includes(query))
  );
}
