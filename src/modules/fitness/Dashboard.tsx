"use client";

import ActionMenu from "@/components/ui/ActionMenu";
import { ChevronDown, Plus, Scale, ScanLine } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { BcaSummary, Workout } from "./model";
import {
  fitnessWeek,
  formatFitnessDate,
  localFitnessDate,
  type WeightReading,
} from "./history";
import { latestBcaMetric, type FitnessRecord } from "./records";
import { button, panel, primary } from "./ui";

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
}: {
  workouts: FitnessRecord<Workout>[];
  scans: FitnessRecord<BcaSummary>[];
  readings: WeightReading[];
  addWorkout: () => void;
  addWeight: () => void;
  addBca: () => void;
}) {
  const { start, end } = fitnessWeek(localFitnessDate());
  const count = workouts.filter(
    ({ payload }) => payload.date >= start && payload.date <= end,
  ).length;
  const latest = workouts[0]?.payload;
  const fat = latestBcaMetric(scans, "body_fat_percent");
  const muscle = latestBcaMetric(scans, "skeletal_muscle_mass_kg");
  const metrics = [
    {
      label: "Workouts this week",
      value: count,
      detail:
        latest && `Last · ${latest.title} · ${formatFitnessDate(latest.date)}`,
    },
    {
      label: "Latest weight",
      value: readings[0] && `${readings[0].weight_kg} kg`,
      detail: readings[0] && formatFitnessDate(readings[0].date),
    },
    {
      label: "Body fat",
      value: fat.value === undefined ? undefined : `${fat.value}%`,
      detail:
        metricChange(fat.value, fat.previous, " pp") ??
        (fat.date && formatFitnessDate(fat.date)),
    },
    {
      label: "Skeletal muscle mass",
      value: muscle.value === undefined ? undefined : `${muscle.value} kg`,
      detail:
        metricChange(muscle.value, muscle.previous, " kg") ??
        (muscle.date && formatFitnessDate(muscle.date)),
    },
  ];
  const lastByDate = new Map<string, number>();
  for (const reading of readings) {
    if (!lastByDate.has(reading.date))
      lastByDate.set(reading.date, reading.weight_kg);
    if (lastByDate.size === 30) break;
  }
  const chart = Array.from(lastByDate, ([date, kg]) => ({
    date: Date.parse(`${date}T00:00:00Z`),
    kg,
  })).reverse();
  const dateLabel = (value: number) =>
    formatFitnessDate(new Date(value).toISOString());

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button className={primary} onClick={addWorkout}>
          <Plus size={16} /> Log workout
        </button>
        <ActionMenu label="More logs" icon={ChevronDown} showLabel>
          <div className="grid gap-1 text-left">
            <button className={button} onClick={addWeight}>
              <Scale size={16} /> Log weight
            </button>
            <button className={button} onClick={addBca}>
              <ScanLine size={16} className="shrink-0" /> Add body composition
              analysis (BCA)
            </button>
          </div>
        </ActionMenu>
      </div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {metrics.map(({ label, value, detail }) => (
          <section className={panel} key={label}>
            <h2 className="text-sm text-zinc-400">{label}</h2>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-zinc-100">
              {value ?? "—"}
            </p>
            {detail && <p className="mt-1 text-xs text-zinc-400">{detail}</p>}
          </section>
        ))}
      </div>
      <section className={panel}>
        <h2 className="flex items-center gap-2 font-semibold text-zinc-100">
          <Scale size={17} className="text-accent" /> Weight trend (kg)
        </h2>
        {chart.length < 2 ? (
          <p className="mt-3 text-sm text-zinc-400">
            Log weight on two different days to see the trend.
          </p>
        ) : (
          <div
            className="mt-4 h-56"
            role="img"
            aria-label={`Weight trend from ${chart[0].kg} kg to ${chart.at(-1)?.kg} kg over the latest ${chart.length} logged days`}
          >
            <ResponsiveContainer
              width="100%"
              height="100%"
              initialDimension={{ width: 300, height: 224 }}
            >
              <LineChart data={chart} margin={{ right: 12, left: 0, top: 10 }}>
                <CartesianGrid
                  vertical={false}
                  stroke="var(--color-zinc-800)"
                />
                <XAxis
                  dataKey="date"
                  type="number"
                  scale="time"
                  domain={["dataMin", "dataMax"]}
                  tickFormatter={dateLabel}
                  tick={{ fontSize: 11, fill: "var(--color-zinc-400)" }}
                  minTickGap={28}
                />
                <YAxis
                  dataKey="kg"
                  width={40}
                  tickFormatter={(value: number) => value.toFixed(1)}
                  domain={["dataMin - 1", "dataMax + 1"]}
                  tick={{ fontSize: 11, fill: "var(--color-zinc-400)" }}
                />
                <Tooltip
                  labelFormatter={(value) => dateLabel(Number(value))}
                  contentStyle={{
                    background: "var(--color-zinc-950)",
                    borderColor: "var(--color-zinc-800)",
                    color: "var(--color-zinc-100)",
                  }}
                />
                <Line
                  type="linear"
                  dataKey="kg"
                  stroke="var(--color-accent)"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
    </div>
  );
}
