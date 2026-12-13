import type { AreaDef, CropConfig, FieldDef } from "../AdminView";
import { formatCalcValue, formatNum, type PeriodData } from "./period-data";
import { calculatePeriod } from "./period-values";
import {
  aggregateSourceValues,
  readRecordedNumber,
  usesAverage,
} from "./source-aggregates";

export function yieldField(crop: CropConfig) {
  const numeric = crop.sourceFields.filter((f) => f.type === "number");
  return (
    numeric.find((f) => f.id === crop.analyticsConfig?.yieldFieldId) ??
    numeric.find((f) => f.name.trim().toLowerCase() === "yield")
  );
}

function figure(
  field: Pick<FieldDef, "name" | "unit">,
  raw: unknown,
  format = "number",
) {
  const value = readRecordedNumber(raw);
  const text =
    format === "text" && typeof raw === "string" && raw.trim() ? raw : null;
  if (
    raw != null &&
    !(typeof raw === "string" && !raw.trim()) &&
    value === null &&
    !text
  )
    throw new Error("Invalid figure");
  return {
    name: field.name,
    unit: field.unit,
    format,
    value,
    display:
      text ??
      (value === null ? null : formatCalcValue(value, format, field.unit)),
  };
}
export type Figure = ReturnType<typeof figure>;
export function sharedPeriod(
  crop: CropConfig,
  areas: AreaDef[],
  label: string,
  data: PeriodData,
  notes: boolean,
) {
  const ids = areas.map((a) => a.id);
  const field = yieldField(crop);
  const yieldIndex = field ? crop.sourceFields.indexOf(field) : -1;
  const rows = areas.map((a) => {
    const figures = crop.sourceFields.map((f) =>
      figure(f, data.source_data?.[a.id]?.[f.id], f.type),
    );
    return { name: a.name, figures, yield: figures[yieldIndex] ?? null };
  });
  const totals = crop.sourceFields.map((f) => {
    const result = aggregateSourceValues(f, ids, data.source_data);
    return {
      ...figure(f, result.value),
      recorded: result.recorded,
      average: usesAverage(f),
    };
  });
  const calculated = calculatePeriod(crop, ids, data);
  return {
    label,
    areas: rows,
    totals,
    yield: totals[yieldIndex] ?? null,
    summary: crop.summaryFields.map((f) =>
      figure(f, data.summary_data?.[f.id], f.type),
    ),
    calculated: crop.calculatedFields.map((f) =>
      figure(f, calculated[f.id], f.format),
    ),
    ...(notes ? { notes: data.notes ?? "" } : {}),
  };
}
export type SharedPeriod = ReturnType<typeof sharedPeriod>;
export type Report = {
  cropKey?: string;
  choices: { key: string; name: string; count: number }[];
  name: string;
  labels: string[];
  periods: SharedPeriod[];
  missing: boolean;
  chronological: boolean;
};
export function sameCoverage(a: SharedPeriod, b: SharedPeriod) {
  return a.areas.every(
    (row, i) =>
      (row.yield?.value != null) === (b.areas[i].yield?.value != null),
  );
}
export function difference(a: Figure | null, b: Figure | null, season: string) {
  if (a?.value == null || b?.value == null) return null;
  const delta = a.value - b.value;
  if (formatNum(Math.abs(delta)) === "0") return "Same yield as " + season;
  return (
    formatCalcValue(Math.abs(delta), "number", a.unit) +
    (delta > 0 ? " more than " : " less than ") +
    season
  );
}
export function compactDifference(a: Figure | null, b: Figure | null) {
  if (a?.value == null || b?.value == null) return null;
  const delta = a.value - b.value;
  if (formatNum(Math.abs(delta)) === "0")
    return { direction: "same" as const, text: "Same" };
  return {
    direction: delta > 0 ? ("up" as const) : ("down" as const),
    text:
      (delta > 0 ? "+" : "−") +
      formatCalcValue(Math.abs(delta), "number", a.unit),
  };
}
