export type WeightReading = {
  id: string;
  date: string;
  weight_kg: number;
  height_cm?: number;
  notes?: string;
  source: "health" | "weigh_in" | "bca";
  recorded_at?: string;
};

export type WeightHistory = {
  profile_id: string | null;
  readings: WeightReading[];
};

export function sortWeightHistory(readings: WeightReading[]) {
  return [...readings].sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      (b.recorded_at ?? "").localeCompare(a.recorded_at ?? "") ||
      b.id.localeCompare(a.id),
  );
}

export function localFitnessDate(now = new Date()) {
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}

export function fitnessWeek(date: string) {
  const day = new Date(`${date}T00:00:00.000Z`);
  const sinceMonday = (day.getUTCDay() + 6) % 7;
  const start = new Date(day);
  start.setUTCDate(day.getUTCDate() - sinceMonday);
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 6);
  return {
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
  };
}

export function formatFitnessDate(date: string) {
  return new Date(`${date.slice(0, 10)}T00:00:00Z`).toLocaleDateString(
    undefined,
    {
      timeZone: "UTC",
      day: "numeric",
      month: "short",
      year: "numeric",
    },
  );
}
