"use client";

import { calculateBMI, formatDate } from "./helpers";
import type { HealthPayload } from "./types";
import type { ProfileOverviewSnapshot } from "./selectors";

export default function OverviewSummaryGrid({
  payload: p,
  snapshot,
}: {
  payload: HealthPayload;
  snapshot: ProfileOverviewSnapshot;
}) {
  const measurement = snapshot.latestMeasurement;
  const bmi =
    p.type !== "pet" && measurement
      ? calculateBMI(measurement.height_cm, measurement.weight_kg)
      : null;
  const fields = [
    ["Born", p.date_of_birth && formatDate(p.date_of_birth)],
    ["Vaccinations", p.vaccinations.length],
    ["Active medications", snapshot.activeMedicationCount],
    ["Visits", p.visits.length],
    [
      "Visit costs (INR)",
      snapshot.totalVisitCostInr > 0 &&
        `₹${snapshot.totalVisitCostInr.toLocaleString("en-IN")}`,
    ],
    ["Lab results", p.lab_results.length],
    ["Documents", p.documents.length],
    ["Measurements", p.measurements.length],
    ["Weight", measurement?.weight_kg && `${measurement.weight_kg} kg`],
    ["BMI", bmi?.toFixed(1)],
    ["Emergency contact", p.emergency_contact],
    ["Insurance", p.insurance_info],
  ].filter(([, value]) => value);
  if (!fields.length && !p.tags.length && !p.notes) return null;
  return (
    <section className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
      <h2 className="text-lg font-semibold tracking-tight text-zinc-50">
        Profile details
      </h2>
      <dl className="space-y-3 text-sm">
        {fields.map(([key, value]) => (
          <div
            key={String(key)}
            className="flex flex-wrap justify-between gap-x-4 gap-y-1"
          >
            <dt className="text-zinc-400">{key}</dt>
            <dd className="wrap-anywhere font-semibold text-zinc-100">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {p.tags.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {p.tags.map((tag) => (
            <span
              key={tag}
              className="max-w-full wrap-anywhere rounded-full bg-zinc-800 px-3 py-1 text-xs text-zinc-200"
            >
              {tag}
            </span>
          ))}
        </div>
      )}
      {p.notes && (
        <p className="whitespace-pre-wrap wrap-anywhere border-t border-zinc-800 pt-3 text-sm text-zinc-300">
          {p.notes}
        </p>
      )}
    </section>
  );
}
