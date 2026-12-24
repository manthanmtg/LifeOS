import { bcaSections, regionKeys, regions, type BcaSummary } from "./model";

export type ReportRow = {
  key: string;
  group: string;
  label: string;
  value: string;
};

export function bcaRows(scan: BcaSummary): ReportRow[] {
  const rows: ReportRow[] = [];
  function add(
    group: string,
    key: string,
    label: string,
    value: unknown,
    unit = "",
  ) {
    if (typeof value !== "number" && typeof value !== "string") return;
    rows.push({
      key,
      group,
      label,
      value: unit ? `${value} ${unit}` : String(value),
    });
  }
  add("Scan details", "device", "Device or source", scan.device);
  add("Scan details", "weight_kg", "Weight", scan.weight_kg, "kg");
  for (const [group, fields] of Object.entries(bcaSections)) {
    for (const [key, field] of Object.entries(fields)) {
      add(group, key, field.label, scan[key as keyof BcaSummary], field.unit);
    }
  }
  for (const region of regionKeys) {
    add(
      "Segmental mass",
      `lean-${region}`,
      `${regions[region]} lean mass`,
      scan.segments?.[region]?.lean_kg,
      "kg",
    );
    add(
      "Segmental mass",
      `fat-${region}`,
      `${regions[region]} fat mass`,
      scan.segments?.[region]?.fat_kg,
      "kg",
    );
  }
  for (const row of [...(scan.impedance ?? [])].sort(
    (a, b) => a.frequency_khz - b.frequency_khz,
  )) {
    for (const region of regionKeys) {
      add(
        "Impedance",
        `${row.frequency_khz}-${region}`,
        `${regions[region]} · ${row.frequency_khz} kHz`,
        row[region],
        "Ω",
      );
    }
  }
  const occurrences = new Map<string, number>();
  for (const metric of scan.custom_metrics ?? []) {
    const identifier = JSON.stringify([metric.label, metric.unit ?? ""]);
    const occurrence = (occurrences.get(identifier) ?? 0) + 1;
    occurrences.set(identifier, occurrence);
    add(
      "Custom metrics",
      `custom-${identifier}-${occurrence}`,
      metric.label,
      metric.value,
      metric.unit,
    );
  }
  add("Notes", "notes", "Notes", scan.notes);
  return rows;
}

export function scanSections(scan: BcaSummary) {
  const sections = new Map<string, ReportRow[]>();
  for (const row of bcaRows(scan)) {
    if (row.group === "Impedance" || row.group === "Segmental mass") continue;
    if (row.key === "asmi_unit" && scan.asmi !== undefined) continue;
    const rows = sections.get(row.group) ?? [];
    rows.push(
      row.key === "asmi" && scan.asmi_unit
        ? { ...row, value: row.value + " " + scan.asmi_unit }
        : row,
    );
    sections.set(row.group, rows);
  }
  return [...sections];
}

export const impedanceRows = (scan: BcaSummary) =>
  [...(scan.impedance ?? [])]
    .sort((a, b) => a.frequency_khz - b.frequency_khz)
    .map((row) => [
      String(row.frequency_khz),
      ...regionKeys.map((key) => String(row[key] ?? "—")),
    ]);
