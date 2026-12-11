import type { SourceFieldDef } from "../AdminView";

/** Read legacy numeric strings without confusing blank inputs with recorded zero. */
export function readRecordedNumber(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (typeof value === "string" && !value.trim()) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export const usesAverage = (field: SourceFieldDef) =>
  field.type === "number" && field.totalsAggregation === "average";

export function aggregateSourceValues(
  field: SourceFieldDef,
  areaIds: string[],
  sourceData: Record<string, Record<string, unknown>> | undefined,
) {
  let sum = 0;
  let recorded = 0;
  for (const areaId of areaIds) {
    const value = readRecordedNumber(sourceData?.[areaId]?.[field.id]);
    if (value === null) continue;
    sum += value;
    recorded++;
  }
  return {
    value: recorded ? (usesAverage(field) ? sum / recorded : sum) : null,
    recorded,
    total: areaIds.length,
  };
}
