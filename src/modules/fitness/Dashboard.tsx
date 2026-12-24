"use client";

import {
  ArrowRight,
  BicepsFlexed,
  Droplets,
  History,
  Plus,
  ScanLine,
} from "lucide-react";
import type { BcaSummary, Workout } from "./model";
import { formatFitnessDate, type WeightReading } from "./history";
import { latestBcaMetric, type FitnessRecord } from "./records";
import { button, panel } from "./ui";
import { WeightTrend } from "./WeightTrend";
import { WorkoutSummary } from "./Workouts";

function metricChange(value?: number, baseline?: number, unit = "") {
  if (value === undefined || baseline === undefined) return undefined;
  const delta = Number((value - baseline).toFixed(2));
  return `${delta > 0 ? "+" : ""}${delta}${unit} since prior scan`;
}

export function FitnessDashboard({
  workouts,
  scans,
  readings,
  addWorkout,
  addWeight,
  addBca,
  viewWorkouts,
  viewHealth,
  repeat,
}: {
  workouts: FitnessRecord<Workout>[];
  scans: FitnessRecord<BcaSummary>[];
  readings: WeightReading[];
  addWorkout: () => void;
  addWeight: () => void;
  addBca: () => void;
  viewWorkouts: () => void;
  viewHealth: () => void;
  repeat: (workout: Workout) => void;
}) {
  const metrics = [
    {
      label: "Body fat",
      unit: "%",
      data: latestBcaMetric(scans, "body_fat_percent"),
      Icon: Droplets,
      tone: "bg-(--series-third)/15 text-(--series-third)",
    },
    {
      label: "Skeletal muscle mass",
      unit: "kg",
      data: latestBcaMetric(scans, "skeletal_muscle_mass_kg"),
      Icon: BicepsFlexed,
      tone: "bg-(--series-secondary)/12 text-(--series-secondary)",
    },
  ];
  return (
    <>
      <div className="grid gap-4 @4xl:grid-cols-[1.65fr_1fr]">
        <WeightTrend {...{ readings, addWeight }} />
        <section className={panel + " flex flex-col"}>
          <div className="flex min-h-10 items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
              <ScanLine className="text-accent" size={20} />
              Body composition
            </h2>
            {scans.length > 0 && (
              <button
                aria-label="View scans in Health Tracker"
                className={button}
                onClick={viewHealth}
              >
                <ArrowRight size={17} />
              </button>
            )}
          </div>
          <dl className="my-2 grid grow divide-y divide-zinc-800">
            {metrics.map(
              ({
                label,
                unit,
                data: { value, date, previous },
                Icon,
                tone,
              }) => (
                <div
                  key={label}
                  className="flex items-center justify-between gap-2 py-4"
                >
                  <dt className="flex items-center gap-3 text-sm font-medium">
                    <span
                      className={`grid size-10 shrink-0 place-items-center rounded-xl ${tone}`}
                    >
                      <Icon size={20} />
                    </span>
                    <span>
                      {label}
                      <span className="mt-0.5 block text-xs font-normal text-zinc-400">
                        {metricChange(
                          value,
                          previous,
                          unit === "%" ? " pp" : " kg",
                        ) ??
                          (date ? formatFitnessDate(date) : "No reading yet")}
                      </span>
                    </span>
                  </dt>
                  <dd className="text-xl font-semibold tabular-nums">
                    {value ?? "—"}{" "}
                    <span className="text-sm font-medium text-zinc-400">
                      {unit}
                    </span>
                  </dd>
                </div>
              ),
            )}
          </dl>
          <button className={button + " w-full bg-accent/5"} onClick={addBca}>
            <Plus size={16} />
            Add BCA scan
          </button>
        </section>
      </div>
      <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <History size={20} className="text-accent" />
            Recent workouts
          </h2>
          {workouts.length > 0 && (
            <button
              onClick={viewWorkouts}
              className="flex min-h-10 items-center gap-1 text-sm font-medium text-zinc-300 hover:text-accent"
            >
              View all <ArrowRight size={16} />
            </button>
          )}
        </div>
        {workouts.length === 0 ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-zinc-700 px-4 py-3">
            <p className="text-sm text-zinc-400">
              Log your first workout to start building your history.
            </p>
            <button className={button} onClick={addWorkout}>
              <Plus size={16} />
              Log workout
            </button>
          </div>
        ) : (
          <ul className="mt-2 divide-y divide-zinc-800">
            {workouts.slice(0, 3).map(({ _id, payload }) => (
              <li className="py-3 last:pb-0" key={_id}>
                <WorkoutSummary workout={payload} repeat={repeat} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
