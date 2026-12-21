import type { AreaDef, CropConfig, CropRecord } from "../AdminView";
import {
  evaluateCalculatedFieldsForAnalytics,
  type AnalyticsFormulaCell,
} from "../FormulaEngine";
import {
  aggregateSourceValues,
  readRecordedNumber,
  usesAverage,
} from "./source-aggregates";

export type Cell = Omit<AnalyticsFormulaCell, "status"> & {
  status: AnalyticsFormulaCell["status"] | "duplicate";
  recorded?: number;
  total?: number;
};
export type Metric = {
  key: string;
  id: string;
  name: string;
  unit?: string;
  format: "number" | "currency" | "percentage";
  group: "source" | "summary" | "calculated";
  aggregation?: "Total" | "Average";
};
export type Period = {
  label: string;
  cells: Map<string, Cell>;
  areas: Map<string, Cell>;
  notes?: string;
  duplicate: boolean;
};
const missing = (): Cell => ({ value: null, status: "missing" });
const invalid = (value: unknown) =>
  value != null &&
  !(typeof value === "string" && !value.trim()) &&
  readRecordedNumber(value) === null;

export function buildCropAnalyticsModel({
  crop,
  areas,
  records,
  orderedPeriods,
}: {
  crop: CropConfig;
  areas: AreaDef[];
  records: Pick<CropRecord, "payload">[];
  orderedPeriods: string[];
}) {
  const metrics: Metric[] = [
    ...crop.sourceFields
      .filter((f) => f.type === "number")
      .map((f) => ({
        key: `source:${f.id}`,
        id: f.id,
        name: f.name,
        unit: f.unit,
        format: "number" as const,
        group: "source" as const,
        aggregation: usesAverage(f) ? ("Average" as const) : ("Total" as const),
      })),
    ...crop.summaryFields
      .filter((f) => f.type === "number")
      .map((f) => ({
        key: `summary:${f.id}`,
        id: f.id,
        name: f.name,
        unit: f.unit,
        format: "number" as const,
        group: "summary" as const,
      })),
    ...crop.calculatedFields.map((f) => ({
      key: `calculated:${f.id}`,
      id: f.id,
      name: f.name,
      unit: f.unit,
      format: f.format,
      group: "calculated" as const,
    })),
  ];
  const originalNames = metrics.map((m) => m.name);
  for (const [index, m] of metrics.entries()) {
    if (
      originalNames.filter((name) => name === originalNames[index]).length > 1
    ) {
      const duplicateUnit =
        metrics.filter(
          (other, otherIndex) =>
            originalNames[otherIndex] === originalNames[index] &&
            other.unit === m.unit,
        ).length > 1;
      m.name += m.unit ? ` (${m.unit})` : "";
      if (duplicateUnit) {
        m.name += ` (${m.id})`;
        if (
          metrics.some(
            (other, otherIndex) =>
              otherIndex !== index &&
              originalNames[otherIndex] === originalNames[index] &&
              other.unit === m.unit &&
              other.id === m.id,
          )
        ) {
          m.name += ` — ${m.group === "source" ? "area rollup" : m.group === "summary" ? "period input" : "calculated"}`;
        }
      }
    }
  }
  const primary =
    metrics.find(
      (m) =>
        m.group === "source" && m.id === crop.analyticsConfig?.yieldFieldId,
    ) ?? metrics.find((m) => m.group === "source");
  const revenue =
    metrics.find(
      (m) =>
        m.group === "calculated" &&
        m.id === crop.analyticsConfig?.revenueFieldId,
    ) ??
    metrics.find((m) => m.group === "calculated" && m.format === "currency");
  const byPeriod = new Map<string, Pick<CropRecord, "payload">[]>();
  for (const record of records) {
    const label = record.payload.schedule_period;
    byPeriod.set(label, [...(byPeriod.get(label) ?? []), record]);
  }
  const periods: Period[] = orderedPeriods.map((label) => {
    const matches = byPeriod.get(label) ?? [];
    const duplicate = matches.length > 1;
    const record = matches[0]?.payload;
    const cells = new Map<string, Cell>();
    const areaCells = new Map<string, Cell>();
    const areaValues: Record<string, Record<string, number>> = {};
    const summaryValues: Record<string, number> = {};
    for (const area of areas) {
      areaValues[area.id] = {};
      for (const field of crop.sourceFields) {
        const value = readRecordedNumber(
          record?.source_data?.[area.id]?.[field.id],
        );
        const raw = record?.source_data?.[area.id]?.[field.id];
        if (value !== null) areaValues[area.id][field.id] = value;
        else if (invalid(raw)) areaValues[area.id][field.id] = NaN;
        areaCells.set(
          `${area.id}\0${field.id}`,
          duplicate
            ? { value: null, status: "duplicate", issue: "Duplicate period" }
            : invalid(raw)
              ? { value: null, status: "invalid", issue: field.name }
              : value === null
                ? missing()
                : { value, status: "recorded" },
        );
      }
    }
    for (const field of crop.sourceFields.filter((f) => f.type === "number")) {
      const aggregate = aggregateSourceValues(
        field,
        areas.map((a) => a.id),
        record?.source_data,
      );
      cells.set(
        `source:${field.id}`,
        duplicate
          ? { value: null, status: "duplicate", issue: "Duplicate period" }
          : (aggregate.value !== null && !Number.isFinite(aggregate.value)) ||
              areas.some((area) =>
                invalid(record?.source_data?.[area.id]?.[field.id]),
              )
            ? { value: null, status: "invalid", issue: field.name }
            : {
                ...aggregate,
                status:
                  aggregate.value === null
                    ? "missing"
                    : aggregate.recorded < aggregate.total
                      ? "partial"
                      : "recorded",
              },
      );
    }
    for (const field of crop.summaryFields.filter((f) => f.type === "number")) {
      const value = readRecordedNumber(record?.summary_data?.[field.id]);
      const raw = record?.summary_data?.[field.id];
      if (value !== null) summaryValues[field.id] = value;
      else if (invalid(raw)) summaryValues[field.id] = NaN;
      cells.set(
        `summary:${field.id}`,
        duplicate
          ? { value: null, status: "duplicate", issue: "Duplicate period" }
          : invalid(raw)
            ? { value: null, status: "invalid", issue: field.name }
            : value === null
              ? missing()
              : { value, status: "recorded" },
      );
    }
    const calculated = evaluateCalculatedFieldsForAnalytics(
      crop.calculatedFields,
      {
        areaValues,
        summaryValues,
        calculatedValues: {},
        areaIds: areas.map((a) => a.id),
        constants: Object.fromEntries(
          (crop.constants ?? []).map((c) => [c.id, c.value]),
        ),
      },
      crop.sourceFields.map((f) => f.id),
      crop.summaryFields.map((f) => f.id),
    );
    const labels = new Map(
      [
        ...crop.sourceFields,
        ...crop.summaryFields,
        ...crop.calculatedFields,
      ].map((field) => [field.id, field.name]),
    );
    for (const field of crop.calculatedFields) {
      const result = calculated[field.id];
      cells.set(
        `calculated:${field.id}`,
        duplicate
          ? { value: null, status: "duplicate", issue: "Duplicate period" }
          : {
              ...result,
              issue: result.issue
                ? (labels.get(result.issue) ?? result.issue)
                : undefined,
            },
      );
    }
    return {
      label,
      cells,
      areas: areaCells,
      notes: duplicate ? undefined : record?.notes,
      duplicate,
    };
  });
  return { metrics, primary, revenue, periods };
}
