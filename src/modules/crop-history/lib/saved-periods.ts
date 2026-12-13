import type { CropConfig } from "../AdminView";

export function spreadsheetOrder(labels: string[], order?: string[]) {
  const unique = [...new Set(labels)];
  if (!order?.length) return unique.sort();
  const offsets = new Map(order.map((label, i) => [label, i]));
  return unique.sort(
    (a, b) =>
      (offsets.get(a) ?? Infinity) - (offsets.get(b) ?? Infinity) ||
      a.localeCompare(b),
  );
}

type Schedule = CropConfig["scheduleType"];
function parse(label: string, schedule: Schedule) {
  const year = Number(label.slice(0, 4));
  if (schedule === "yearly") {
    if (/^\d{4}$/.test(label)) return { family: "year", year, slot: 0 };
    const end = /^\d{4}[-–](\d{2}|\d{4})$/.exec(label)?.[1];
    if (end && Number(end) === (end.length === 2 ? (year + 1) % 100 : year + 1))
      return { family: "range", year, slot: 0 };
    return;
  }
  const match =
    schedule === "half-yearly"
      ? /^\d{4}[ -]H([12])$/.exec(label)
      : schedule === "quarterly"
        ? /^\d{4}[ -]Q([1-4])$/.exec(label)
        : schedule === "monthly"
          ? /^\d{4}-(0[1-9]|1[0-2])$/.exec(label)
          : null;
  if (match) return { family: schedule, year, slot: Number(match[1]) };
}

export type ReaderQuery = {
  crop?: string;
  season?: string;
  compare?: string;
  through?: string;
  seasons?: string;
};
export type ReportMode = boolean | "analytics";
export function selectPeriods(
  crop: Pick<CropConfig, "scheduleType" | "periodOrder">,
  labels: string[],
  mode: ReportMode,
  query: ReaderQuery,
) {
  const ordered = spreadsheetOrder(labels, crop.periodOrder);
  if (mode === false) {
    const index =
      query.through === undefined ? -1 : ordered.indexOf(query.through);
    const end =
      index < 0
        ? ordered.length
        : Math.min(ordered.length, Math.max(4, index + 1));
    return {
      labels: ordered,
      selected: ordered.slice(Math.max(0, end - 4), end),
      missing: query.through !== undefined && index < 0,
      chronological: false,
    };
  }
  const entries = ordered.map((label) => ({
    label,
    date: parse(label, crop.scheduleType),
  }));
  const chronological =
    entries.every(
      ({ date }) => date && date.family === entries[0].date?.family,
    ) &&
    new Set(entries.map(({ date }) => date!.year * 12 + date!.slot)).size ===
      entries.length;
  if (chronological)
    entries.sort(
      (a, b) => b.date!.year - a.date!.year || b.date!.slot - a.date!.slot,
    );
  else entries.reverse();
  if (mode === "analytics") {
    const parsed = Number(query.seasons);
    const requestedCount = Number.isInteger(parsed) && parsed > 0 ? parsed : 5;
    const count = Math.min(ordered.length, Math.max(1, requestedCount));
    const selected = chronological
      ? entries
          .slice(0, count)
          .reverse()
          .map((e) => e.label)
      : ordered.slice(-count);
    return {
      labels: entries.map((e) => e.label),
      selected: ordered.length ? selected : [],
      chronological,
      missing: false,
    };
  }
  const requested = entries.find((e) => e.label === query.season);
  const current = requested ?? entries[0];
  const manual = entries.find(
    (e) => e.label === query.compare && e !== current,
  );
  const previous =
    chronological && current
      ? entries.find(
          (e) =>
            e.date!.year < current.date!.year &&
            e.date!.slot === current.date!.slot,
        )
      : undefined;
  const comparison = query.compare === "" ? undefined : (manual ?? previous);
  return {
    labels: entries.map((e) => e.label),
    selected: current
      ? [current.label, ...(comparison ? [comparison.label] : [])]
      : [],
    chronological,
    missing:
      (query.season !== undefined && !requested) ||
      Boolean(query.compare && !ordered.includes(query.compare)),
  };
}
