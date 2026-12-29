"use client";
import { useId, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChartSpline,
  Plus,
  TrendingUp,
  TrendingDown,
  MoveRight,
  Scale,
  Waves,
} from "lucide-react";
import {
  AreaChart,
  Area,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  ReferenceDot,
} from "recharts";
import { cn } from "@/lib/utils";
import {
  formatFitnessDate,
  localFitnessDate,
  type WeightReading,
} from "./history";
import { weightSeries, weightStats } from "./progress";
import styles from "./Fitness.module.css";

const ranges = { "30D": 30, "90D": 90, "1Y": 365, All: undefined };
const tick = { fontSize: 12, fill: "var(--axis)" };
const dateLabel = (date: number) =>
  formatFitnessDate(new Date(date).toISOString());

export function WeightTrend({
  readings,
  addWeight,
}: {
  readings: WeightReading[];
  addWeight: () => void;
}) {
  const [range, setRange] = useState<keyof typeof ranges>("All");
  const gradient = useId();
  const today = localFitnessDate();
  const chart = weightSeries(readings, today, ranges[range]);
  const stats = weightStats(chart);
  const first = chart[0];
  const last = chart.at(-1);
  const canShowMore =
    range !== "All" &&
    (last ? weightSeries(readings, today).length > 1 : readings.length > 0);
  const delta = last ? Number((last.kg - first.kg).toFixed(2)) : 0;
  const Trend = delta > 0 ? TrendingUp : delta < 0 ? TrendingDown : MoveRight;
  const sameYear =
    last &&
    new Date(first.date).getUTCFullYear() ===
      new Date(last.date).getUTCFullYear();
  return (
    <section
      className={cn(
        styles.trend,
        "@container relative flex min-w-0 flex-col overflow-hidden rounded-3xl p-5 @lg:p-6",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2.5 text-lg font-semibold tracking-tight">
          <span className="grid size-10 place-items-center rounded-xl border border-(--ink-chart)/20 bg-(--ink-chart)/10 text-(--ink-chart)">
            <ChartSpline size={21} />
          </span>
          Weight trend
        </h2>
        <div
          role="group"
          aria-label="Weight trend range"
          className="flex w-full rounded-full border border-current/10 bg-(--ink-panel)/55 p-1 @sm:w-auto"
        >
          {(Object.keys(ranges) as (keyof typeof ranges)[]).map((key) => (
            <button
              key={key}
              aria-pressed={range === key}
              onClick={() => setRange(key)}
              className={cn(
                "min-h-11 min-w-11 grow rounded-full px-2 text-xs font-semibold transition-colors @md:min-h-9",
                range === key
                  ? "bg-(--ink-chart) text-(--ink-panel) shadow-sm"
                  : "text-(--axis) hover:bg-current/10 hover:text-(--ink-text)",
              )}
            >
              {key}
            </button>
          ))}
        </div>
      </div>
      {last && (
        <div className="mt-5" aria-live="polite">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="text-5xl font-semibold leading-none tracking-[-0.05em] tabular-nums @md:text-[3.5rem]">
              {last.kg}
              <span className="ml-2 text-xl font-medium tracking-normal text-(--axis)">
                kg
              </span>
            </p>
            {chart.length > 1 && (
              <span
                className="inline-flex items-center gap-1.5 rounded-full bg-(--ink-chart)/15 px-3 py-1.5 text-sm font-semibold text-(--ink-chart)"
                title={"Since " + dateLabel(first.date)}
              >
                <Trend size={16} />
                {delta > 0 ? "+" : ""}
                {delta} kg
                <span className="sr-only"> since {dateLabel(first.date)}</span>
              </span>
            )}
          </div>
          <p className="mt-2 text-xs text-(--axis)">
            {chart.length > 1
              ? dateLabel(first.date) + " – " + dateLabel(last.date)
              : "Last logged " + dateLabel(last.date)}
          </p>
        </div>
      )}
      {last && chart.length > 1 && stats ? (
        <>
          <div
            className="mt-4 mb-3 h-44"
            role="img"
            aria-label={`Weight in kg, ${first.kg} to ${last.kg} over ${chart.length} logged days`}
          >
            <ResponsiveContainer
              width="100%"
              height="100%"
              initialDimension={{ width: 300, height: 176 }}
            >
              <AreaChart
                data={chart}
                margin={{ right: 18, top: 12, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
                    <stop
                      offset="0%"
                      stopColor="var(--ink-chart)"
                      stopOpacity={0.44}
                    />
                    <stop
                      offset="100%"
                      stopColor="var(--ink-chart)"
                      stopOpacity={0.01}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  vertical={false}
                  stroke="var(--grid)"
                  strokeDasharray="3 5"
                />
                <XAxis
                  dataKey="date"
                  type="number"
                  scale="utc"
                  domain={["dataMin", "dataMax"]}
                  tickFormatter={(date) =>
                    new Date(date).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                      year: sameYear ? undefined : "2-digit",
                      timeZone: "UTC",
                    })
                  }
                  minTickGap={22}
                  tick={tick}
                  tickMargin={9}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  width={40}
                  domain={[
                    (min: number) => Math.max(0, Math.floor(min - 0.25)),
                    (max: number) => Math.ceil(max + 0.25),
                  ]}
                  tick={tick}
                  tickMargin={11}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  labelFormatter={(value) => dateLabel(Number(value))}
                  cursor={{ stroke: "var(--axis)", strokeDasharray: "4 4" }}
                  contentStyle={{
                    background: "var(--ink-panel)",
                    border: "1px solid var(--grid)",
                    borderRadius: 12,
                    fontSize: 13,
                  }}
                />
                <Area
                  name="Weight"
                  unit=" kg"
                  type="linear"
                  dataKey="kg"
                  stroke="var(--ink-chart)"
                  strokeWidth={3}
                  fill={`url(#${gradient})`}
                  dot={
                    chart.length <= 24
                      ? { fill: "var(--ink-panel)", strokeWidth: 2.5, r: 4 }
                      : false
                  }
                  activeDot={{ r: 6 }}
                  isAnimationActive={false}
                />
                <ReferenceDot
                  x={last.date}
                  y={last.kg}
                  fill="var(--ink-chart)"
                  r={12}
                  fillOpacity={0.22}
                  stroke="none"
                />
                <ReferenceDot
                  x={last.date}
                  y={last.kg}
                  fill="var(--ink-chart)"
                  r={5}
                  stroke="var(--ink-text)"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <dl className="mt-auto grid grid-cols-3 divide-x divide-(--grid) border-t border-(--grid) pt-4">
            {[
              { label: "Low", value: stats.low, Icon: ArrowDownRight },
              { label: "Average", value: stats.average, Icon: Waves },
              { label: "High", value: stats.high, Icon: ArrowUpRight },
            ].map(({ label, value, Icon }) => (
              <div key={label} className="pl-2 first:pl-0 @sm:pl-6">
                <dt className="flex items-center gap-1.5 text-xs font-medium text-(--axis)">
                  <Icon
                    className="hidden text-(--ink-chart) @[18rem]:block"
                    size={15}
                  />
                  {label}
                </dt>
                <dd className="mt-1 text-base font-semibold tracking-tight tabular-nums @sm:text-lg">
                  {value}{" "}
                  <span className="text-xs font-medium text-(--axis)">kg</span>
                </dd>
              </div>
            ))}
          </dl>
        </>
      ) : (
        <div className="mt-5 flex min-h-40 grow flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-current/20 bg-current/5 p-5 text-center text-sm">
          <Scale className="text-(--ink-chart)" size={28} />
          {last
            ? "Log weight on another day to see a trend."
            : readings.length
              ? "No readings in this period."
              : "Log your first weight to start tracking changes."}
          {canShowMore ? (
            <button
              className="min-h-11 font-semibold text-(--ink-chart)"
              onClick={() => setRange("All")}
            >
              Show all readings
            </button>
          ) : (
            <button
              className="flex min-h-11 items-center gap-1 font-semibold text-(--ink-chart)"
              onClick={addWeight}
            >
              <Plus size={16} />
              Log weight
            </button>
          )}
        </div>
      )}
    </section>
  );
}
