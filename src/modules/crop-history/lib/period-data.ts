import type { SourceFieldDef } from "../AdminView";
import { usesAverage } from "./source-aggregates";

export interface PeriodData {
  _id?: string;
  source_data: Record<string, Record<string, number | string>>;
  summary_data: Record<string, number | string>;
  notes?: string;
}

export function emptyPeriod(): PeriodData {
  return { source_data: {}, summary_data: {}, notes: "" };
}

export function withSourceValue(
  period: PeriodData,
  areaId: string,
  field: SourceFieldDef,
  value: string,
): PeriodData {
  const areaData = { ...period.source_data[areaId] };
  if (value === "" && usesAverage(field)) delete areaData[field.id];
  else areaData[field.id] = value === "" ? "" : Number(value);

  return {
    ...period,
    source_data: { ...period.source_data, [areaId]: areaData },
  };
}

export function formatNum(value: number, decimals = 1): string {
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatCalcValue(
  value: number,
  format?: string,
  unit?: string,
): string {
  if (format === "currency") {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(value);
  }
  if (format === "percentage") return `${formatNum(value)}%`;
  return unit ? `${formatNum(value)} ${unit}` : formatNum(value);
}

// Clearing a previously empty input can leave an empty key or area behind.
// Ignore those placeholders, but retain zero (it counts toward an average).
export function periodChanged(draft: PeriodData, saved?: PeriodData) {
  if (!saved) return true;
  if (draft === saved) return false;
  const sameValues = (
    a: PeriodData["summary_data"] = {},
    b: PeriodData["summary_data"] = {},
  ) =>
    [...new Set([...Object.keys(a), ...Object.keys(b)])].every(
      (key) => String(a[key] ?? "") === String(b[key] ?? ""),
    );
  if (
    (draft.notes ?? "") !== (saved.notes ?? "") ||
    !sameValues(draft.summary_data, saved.summary_data)
  )
    return true;
  return [
    ...new Set([
      ...Object.keys(draft.source_data),
      ...Object.keys(saved.source_data),
    ]),
  ].some(
    (area) => !sameValues(draft.source_data[area], saved.source_data[area]),
  );
}
