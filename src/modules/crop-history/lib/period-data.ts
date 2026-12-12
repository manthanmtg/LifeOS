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
