"use client";

import { WeightHistory } from "./WeightHistory";
import { Composition } from "./Composition";
import { useState } from "react";
import {
  ChevronDown,
  FileDown,
  Files,
  GitCompareArrows,
  Pencil,
  Trash2,
  ScanLine,
} from "lucide-react";
import { bcaSections, regionKeys, regions, type BcaSummary } from "./model";
import { formatFitnessDate, type WeightReading } from "./history";
import { sameFitnessDevice, type FitnessRecord } from "./records";
import { WeightTrend } from "./WeightTrend";
import { deleteButton, button, input, panel } from "./ui";

type ReportRow = { key: string; group: string; label: string; value: string };

function bcaRows(scan: BcaSummary): ReportRow[] {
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

function ScanComparison({ scans }: { scans: FitnessRecord<BcaSummary>[] }) {
  const [firstId, setFirstId] = useState("");
  const [secondId, setSecondId] = useState("");
  const first = scans.find(({ _id }) => _id === firstId) ?? scans[0];
  const second = scans.find(
    ({ _id }) => _id === secondId && _id !== first?._id,
  );
  if (!first) return null;

  const leading = bcaRows(first.payload);
  const other = new Map(
    second ? bcaRows(second.payload).map((row) => [row.key, row]) : [],
  );
  const leadingKeys = new Set(leading.map(({ key }) => key));
  const rows = [
    ...leading,
    ...Array.from(other.values()).filter(({ key }) => !leadingKeys.has(key)),
  ];
  const groups = new Map<string, ReportRow[]>();
  for (const row of rows) {
    const group = groups.get(row.group) ?? [];
    group.push(row);
    groups.set(row.group, group);
  }

  return (
    <section className={panel}>
      <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
        <GitCompareArrows size={20} className="text-(--series-primary)" />
        Scan details and comparison
      </h2>
      <div className="my-4 grid gap-3 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1.5 text-sm font-medium text-zinc-300">
          Scan
          <select
            className={input}
            value={first._id}
            onChange={(event) => {
              setFirstId(event.target.value);
              if (event.target.value === secondId) setSecondId("");
            }}
          >
            {scans.map((scan) => (
              <option key={scan._id} value={scan._id}>
                {scanLabel(scan.payload)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid min-w-0 gap-1.5 text-sm font-medium text-zinc-300">
          Compare with
          <select
            className={input}
            value={second?._id ?? ""}
            onChange={(event) => setSecondId(event.target.value)}
            disabled={scans.length < 2}
          >
            <option value="">Select another scan</option>
            {scans
              .filter(({ _id }) => _id !== first._id)
              .map((scan) => (
                <option key={scan._id} value={scan._id}>
                  {scanLabel(scan.payload)}
                </option>
              ))}
          </select>
        </label>
      </div>
      {second &&
        !sameFitnessDevice(first.payload.device, second.payload.device) && (
          <p className="mb-3 text-sm text-zinc-400">
            These scans list different devices or sources.
          </p>
        )}
      <div className="space-y-2">
        {Array.from(groups.entries()).map(([group, fields]) => (
          <details
            key={group}
            className="group rounded-2xl border border-(--hairline) bg-zinc-950/60 p-4 open:bg-(--surface)"
            open={group === "Scan details"}
          >
            <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold">
              {group}
              <span className="rounded-lg bg-(--series-primary)/10 px-2 py-1 text-xs text-zinc-300">
                {fields.length}
              </span>
              <ChevronDown
                size={16}
                className="ml-auto transition-transform group-open:rotate-180"
              />
            </summary>
            <table className="mt-4 w-full table-fixed text-left text-sm tabular-nums">
              <thead className="bg-(--series-primary)/10 text-xs text-zinc-300">
                <tr>
                  <th
                    scope="col"
                    className="w-1/2 px-1 py-3 font-medium @md:px-3"
                  >
                    Measurement
                  </th>
                  <th scope="col" className="px-1 py-3 font-medium @md:px-3">
                    {formatFitnessDate(first.payload.date)}
                  </th>
                  {second && (
                    <th scope="col" className="px-1 py-3 font-medium @md:px-3">
                      {formatFitnessDate(second.payload.date)}
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {fields.map(({ key, label, value }) => (
                  <tr key={key} className="border-t border-zinc-800 align-top">
                    <th
                      scope="row"
                      className="break-words px-1 py-3 font-medium @md:px-3 text-zinc-300"
                    >
                      {label}
                    </th>
                    <td className="wrap-anywhere px-1 py-3 font-semibold text-zinc-100 @md:px-3">
                      {leadingKeys.has(key) ? value : "—"}
                    </td>
                    {second && (
                      <td className="wrap-anywhere px-1 py-3 font-semibold text-zinc-100 @md:px-3">
                        {other.get(key)?.value ?? "—"}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        ))}
      </div>
    </section>
  );
}

function scanLabel(scan: BcaSummary) {
  return [formatFitnessDate(scan.date), scan.device, `${scan.weight_kg} kg`]
    .filter(Boolean)
    .join(" · ");
}

export function HealthTracker({
  scans,
  readings,
  addWeight,
  addBca,
  editWeight,
  editBca,
  download,
  remove,
}: {
  scans: FitnessRecord<BcaSummary>[];
  readings: WeightReading[];
  addWeight: () => void;
  addBca: () => void;
  editWeight: (id: string) => void;
  editBca: (id: string) => void;
  download: (id: string) => void;
  remove: (id: string, label: string) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 @4xl:grid-cols-[1.45fr_1fr]">
        <WeightTrend readings={readings} addWeight={addWeight} />
        <WeightHistory {...{ readings, addWeight, editWeight, remove }} />
      </div>
      <Composition scan={scans[0]?.payload} addBca={addBca} />
      {scans.length > 0 && (
        <section className={panel}>
          <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <Files size={20} className="text-(--series-primary)" />
            Scan history
          </h2>
          <ul className="mt-3 max-h-64 divide-y divide-(--hairline) overflow-y-auto p-1">
            {scans.map(({ _id, payload }) => (
              <li
                key={_id}
                className="flex flex-wrap items-center justify-between gap-2 py-3"
              >
                <p className="flex items-center gap-3 wrap-anywhere text-sm font-medium text-zinc-200">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-(--series-secondary)/10 text-(--series-secondary)">
                    <ScanLine size={20} />
                  </span>
                  {scanLabel(payload)}
                </p>
                <div className="flex flex-wrap gap-2">
                  {payload.attachment?.filename && (
                    <button className={button} onClick={() => download(_id)}>
                      <FileDown size={16} />
                      Report
                    </button>
                  )}
                  <button className={button} onClick={() => editBca(_id)}>
                    <Pencil size={15} />
                    Edit
                  </button>
                  <button
                    className={deleteButton}
                    onClick={() => remove(_id, "BCA scan")}
                  >
                    <Trash2 size={15} />
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <ScanComparison scans={scans} />
    </div>
  );
}
