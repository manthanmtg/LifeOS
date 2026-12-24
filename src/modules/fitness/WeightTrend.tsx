"use client";
import { useId, useState } from "react";
import { Scale, Plus, TrendingUp, TrendingDown, MoveRight } from "lucide-react";
import {
  AreaChart,
  Area,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { cn } from "@/lib/utils";
import {
  formatFitnessDate,
  localFitnessDate,
  type WeightReading,
} from "./history";
import { weightSeries } from "./progress";
import { button, panel } from "./ui";

const ranges = { "30D": 30, "90D": 90, "1Y": 365, All: undefined };
const tick = { fontSize: 12, fill: "var(--zinc-400)" };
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
  const chart = weightSeries(readings, localFitnessDate(), ranges[range]);
  const first = chart[0];
  const last = chart.at(-1);
  const delta = last ? Number((last.kg - first.kg).toFixed(2)) : 0;
  const Trend = delta > 0 ? TrendingUp : delta < 0 ? TrendingDown : MoveRight;
  const sameYear =
    last &&
    new Date(first.date).getUTCFullYear() ===
      new Date(last.date).getUTCFullYear();
  return (
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
          <Scale size={20} className="text-accent" />
          Weight trend
        </h2>
        <div
          role="group"
          aria-label="Weight trend range"
          className="flex w-full rounded-xl bg-zinc-800/45 p-1 @md:w-auto"
        >
          {(Object.keys(ranges) as (keyof typeof ranges)[]).map((key) => (
            <button
              key={key}
              aria-pressed={range === key}
              onClick={() => setRange(key)}
              className={cn(
                "min-h-10 min-w-10 grow @md:min-h-8 rounded-lg px-2 text-xs font-semibold transition-colors",
                range === key
                  ? "bg-(--surface) text-zinc-100 shadow-sm"
                  : "text-zinc-400 hover:text-zinc-100",
              )}
            >
              {key}
            </button>
          ))}
        </div>
      </div>
      {last && (
        <div
          className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1"
          aria-live="polite"
        >
          <p className="text-4xl font-semibold tracking-tight tabular-nums">
            {last.kg}
            <span className="ml-1.5 text-lg font-medium text-zinc-400">kg</span>
          </p>
          <div className="text-xs text-zinc-400">
            {chart.length > 1 && (
              <p className="flex items-center gap-1 font-medium text-zinc-200">
                <Trend size={15} />
                {delta > 0 ? "+" : ""}
                {delta} kg since {dateLabel(first.date)}
              </p>
            )}
            <p>Last logged {dateLabel(last.date)}</p>
          </div>
        </div>
      )}
      {last && chart.length > 1 ? (
        <div
          className="mt-5 h-44"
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
              margin={{ right: 10, top: 10, left: 0, bottom: 0 }}
            >
              <defs>
                <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor="var(--accent)"
                    stopOpacity={0.28}
                  />
                  <stop
                    offset="100%"
                    stopColor="var(--accent)"
                    stopOpacity={0.02}
                  />
                </linearGradient>
              </defs>
              <CartesianGrid
                vertical={false}
                stroke="var(--zinc-800)"
                strokeDasharray="4 4"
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
                minTickGap={26}
                tick={tick}
                tickMargin={9}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                width={44}
                domain={[
                  (min: number) => Math.max(0, Math.floor(min - 0.25)),
                  (max: number) => Math.ceil(max + 0.25),
                ]}
                tick={tick}
                tickMargin={10}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                labelFormatter={(value) => dateLabel(Number(value))}
                contentStyle={{
                  background: "var(--surface)",
                  border: "1px solid var(--hairline)",
                  borderRadius: 12,
                  fontSize: 13,
                }}
              />
              <Area
                name="Weight"
                unit=" kg"
                type="linear"
                dataKey="kg"
                stroke="var(--accent)"
                strokeWidth={3}
                fill={`url(#${gradient})`}
                dot={
                  chart.length <= 24
                    ? { fill: "var(--surface)", strokeWidth: 2.5, r: 4 }
                    : false
                }
                activeDot={{ r: 5 }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="mt-4 flex min-h-40 flex-col items-center justify-center gap-3 rounded-xl bg-accent/5 p-4 text-center text-sm text-zinc-400">
          {last
            ? "Log weight on another day to see a trend."
            : readings.length
              ? "No readings in this period."
              : "Log your first weight to start tracking changes."}
          {readings.length > 0 && range !== "All" ? (
            <button className={button} onClick={() => setRange("All")}>
              Show all readings
            </button>
          ) : (
            <button className={button} onClick={addWeight}>
              <Plus size={16} />
              Log weight
            </button>
          )}
        </div>
      )}
    </section>
  );
}
