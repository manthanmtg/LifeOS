"use client";

import Link from "@/components/shell/AdminNavigation";
import { useState } from "react";
import { Scale, ScanLine } from "lucide-react";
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
      <h2 className="font-semibold text-zinc-100">
        Scan details and comparison
      </h2>
      <div className="my-4 grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm text-zinc-300">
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
        <label className="grid gap-1 text-sm text-zinc-300">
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
            className="rounded-lg border border-zinc-800 p-3"
            open={group === "Scan details"}
          >
            <summary className="cursor-pointer text-lg font-semibold tracking-tight tabular-nums">
              {group}
            </summary>
            <table className="mt-2 w-full table-fixed text-left text-sm">
              <thead className="text-xs text-zinc-400">
                <tr>
                  <th scope="col" className="w-1/2 p-1 font-medium">
                    Measurement
                  </th>
                  <th scope="col" className="p-1 font-medium">
                    {formatFitnessDate(first.payload.date)}
                  </th>
                  {second && (
                    <th scope="col" className="p-1 font-medium">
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
                      className="break-words p-1 font-medium text-zinc-300"
                    >
                      {label}
                    </th>
                    <td className="break-words p-1 text-zinc-100">
                      {leadingKeys.has(key) ? value : "—"}
                    </td>
                    {second && (
                      <td className="break-words p-1 text-zinc-100">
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
  editWeight,
  editBca,
  download,
  remove,
}: {
  scans: FitnessRecord<BcaSummary>[];
  readings: WeightReading[];
  addWeight: () => void;
  editWeight: (id: string) => void;
  editBca: (id: string) => void;
  download: (id: string) => void;
  remove: (id: string, label: string) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 @4xl:grid-cols-[1.45fr_1fr]">
        <WeightTrend readings={readings} addWeight={addWeight} />
        <section className={panel}>
          <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <Scale size={20} className="text-accent" />
            Weight history
          </h2>
          {readings.length === 0 && (
            <p className="mt-4 rounded-xl bg-accent/5 p-5 text-sm text-zinc-400">
              Use Log weight to record your first weigh-in.
            </p>
          )}
          <ul className="mt-2 max-h-64 divide-y divide-zinc-800 overflow-y-auto p-1">
            {readings.map((reading) => (
              <li
                key={`${reading.source}:${reading.id}`}
                className="flex flex-wrap items-center justify-between gap-2 py-3"
              >
                <div className="min-w-0 wrap-anywhere">
                  <p className="text-lg font-semibold tracking-tight tabular-nums">
                    {reading.weight_kg} kg
                  </p>
                  <p className="text-xs text-zinc-400">
                    {formatFitnessDate(reading.date)} ·{" "}
                    {reading.source === "bca"
                      ? "BCA"
                      : reading.source === "health"
                        ? "Health"
                        : "Weigh-in"}
                  </p>
                  {reading.notes && (
                    <p className="mt-1 break-words text-xs text-zinc-400">
                      {reading.notes}
                    </p>
                  )}
                </div>
                {reading.source === "weigh_in" && (
                  <div className="flex gap-2">
                    <button
                      className={button}
                      onClick={() => editWeight(reading.id)}
                    >
                      Edit
                    </button>
                    <button
                      className={deleteButton}
                      onClick={() => remove(reading.id, "weigh-in")}
                    >
                      Delete
                    </button>
                  </div>
                )}
                {reading.source === "health" && (
                  <Link
                    href="/admin/health"
                    className="text-sm text-accent hover:underline"
                  >
                    Edit in Health
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>
      <section className={panel}>
        <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
          <ScanLine size={20} className="text-accent" />
          Body composition scans
        </h2>
        {scans.length === 0 && (
          <p className="mt-4 rounded-xl bg-accent/5 p-5 text-sm text-zinc-400">
            Add a BCA scan to track body composition and compare reports.
          </p>
        )}
        <ul className="mt-2 max-h-64 divide-y divide-zinc-800 overflow-y-auto p-1">
          {scans.map(({ _id, payload }) => (
            <li
              key={_id}
              className="flex flex-wrap items-center justify-between gap-2 py-3"
            >
              <p className="wrap-anywhere text-sm text-zinc-200">
                {scanLabel(payload)}
              </p>
              <div className="flex flex-wrap gap-2">
                {payload.attachment?.filename && (
                  <button className={button} onClick={() => download(_id)}>
                    Report
                  </button>
                )}
                <button className={button} onClick={() => editBca(_id)}>
                  Edit
                </button>
                <button
                  className={deleteButton}
                  onClick={() => remove(_id, "BCA scan")}
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>
      <ScanComparison scans={scans} />
    </div>
  );
}
