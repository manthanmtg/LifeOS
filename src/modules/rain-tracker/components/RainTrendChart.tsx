"use client";

import { useState } from "react";
import { CalendarDays, ChevronDown } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { cn } from "@/lib/utils";
import type { RainChartType, RainDisplayUnit } from "../types";
import { formatRainDisplay, formatRainValue } from "../utils";
import { controlClass } from "./styles";

export function RainTrendChart({
  monthlyAggregate,
  chartType,
  displayUnit,
}: {
  monthlyAggregate: Record<string, number>;
  chartType: RainChartType;
  displayUnit: RainDisplayUnit;
}) {
  const [narrow, setNarrow] = useState(false);
  const [selectedYear, setSelectedYear] = useState("");
  const years = Array.from(
    new Set(Object.keys(monthlyAggregate).map((key) => key.slice(0, 4))),
  )
    .sort()
    .reverse();
  const year = years.includes(selectedYear) ? selectedYear : years[0];
  const Chart = chartType === "area" ? AreaChart : BarChart;
  const axisUnit = displayUnit === "in-cents" ? "cents" : displayUnit;
  const label = (value: number) => formatRainDisplay(value, displayUnit);

  const months = Array.from({ length: 12 }, (_, index) => {
    const key = `${year}-${String(index + 1).padStart(2, "0")}`;
    const totalMm = monthlyAggregate[key];
    return {
      name: new Date(Number(year ?? 2000), index, 1).toLocaleDateString(
        undefined,
        {
          month: "short",
        },
      ),
      amount:
        totalMm === undefined ? null : formatRainValue(totalMm, displayUnit),
      totalMm,
    };
  });
  const total = months.reduce((sum, month) => sum + (month.totalMm ?? 0), 0);
  const recorded = months.filter((m) => m.amount !== null);

  return (
    <div className="flex min-w-0 flex-col justify-between gap-4 px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-zinc-100">
            Monthly rainfall
          </h2>
          {year && (
            <p aria-live="polite" className="mt-1 text-sm text-zinc-400">
              <span className="font-medium text-zinc-200">
                {label(formatRainValue(total, displayUnit))}
              </span>{" "}
              over {recorded.length}{" "}
              {recorded.length === 1 ? "month" : "months"}
            </p>
          )}
        </div>
        {years.length > 1 ? (
          <label className="relative">
            <span className="sr-only">Chart year</span>
            <CalendarDays
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-3.5 size-4 text-zinc-400"
            />
            <select
              className={cn(
                controlClass,
                "appearance-none pl-9 pr-8 font-medium",
              )}
              value={year}
              onChange={(e) => setSelectedYear(e.target.value)}
            >
              {years.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute right-2.5 top-3.5 size-4 text-zinc-400"
            />
          </label>
        ) : (
          year && (
            <span className="flex items-center gap-2 pt-1 text-sm font-medium text-zinc-300">
              <CalendarDays
                aria-hidden="true"
                className="size-4 text-zinc-500"
              />
              {year}
            </span>
          )
        )}
      </div>
      {year ? (
        <>
          <div className="h-40 w-full @2xl/rain-overview:h-44">
            <ResponsiveContainer
              width="100%"
              height="100%"
              minWidth={0}
              minHeight={0}
              initialDimension={{ width: 300, height: 176 }}
              onResize={(width) => setNarrow(width < 460)}
            >
              <Chart
                aria-label={`Monthly rainfall in ${axisUnit} for ${year}`}
                data={months}
                margin={{ top: 8, right: 6, left: 0, bottom: 0 }}
              >
                <CartesianGrid
                  stroke="var(--zinc-800)"
                  vertical={false}
                  strokeDasharray="4 4"
                />
                <XAxis
                  dataKey="name"
                  scale="band"
                  tick={{ fill: "var(--zinc-400)", fontSize: 12 }}
                  tickLine={false}
                  axisLine={{ stroke: "var(--zinc-800)" }}
                  interval={0}
                  tickFormatter={(name: string) =>
                    narrow ? name.slice(0, 1) : name
                  }
                  tickMargin={10}
                  height={26}
                />
                <YAxis
                  tick={{ fill: "var(--zinc-500)", fontSize: 12 }}
                  tickLine={false}
                  axisLine={false}
                  width={38}
                  tickMargin={8}
                  tickCount={5}
                  allowDecimals={axisUnit !== "cents"}
                  tickFormatter={(value: number) =>
                    value.toLocaleString(undefined, {
                      notation:
                        Math.abs(value) >= 1000 ? "compact" : "standard",
                      maximumFractionDigits: 3,
                    })
                  }
                />
                <Tooltip
                  filterNull={false}
                  cursor={{
                    fill: "var(--accent)",
                    fillOpacity: 0.06,
                    stroke: "var(--zinc-700)",
                  }}
                  contentStyle={{
                    backgroundColor: "var(--zinc-950)",
                    borderColor: "var(--zinc-800)",
                    borderRadius: "8px",
                    color: "var(--zinc-100)",
                    fontSize: "12px",
                  }}
                  itemStyle={{ color: "var(--zinc-100)" }}
                  formatter={(value) => [
                    value == null ? "No readings" : label(Number(value)),
                    "Rainfall",
                  ]}
                />
                {chartType === "area" ? (
                  <Area
                    type="monotone"
                    dataKey="amount"
                    stroke="var(--accent)"
                    fill="var(--accent)"
                    fillOpacity={0.12}
                    strokeWidth={2}
                    dot={{ r: 3, fill: "var(--accent)" }}
                    isAnimationActive={false}
                  />
                ) : (
                  <Bar
                    dataKey="amount"
                    fill="var(--accent)"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={36}
                    isAnimationActive={false}
                  />
                )}
                {recorded
                  .filter((m) => m.amount === 0)
                  .map((m) => (
                    <ReferenceDot
                      key={m.name}
                      x={m.name}
                      y={0}
                      r={3}
                      fill="var(--accent)"
                      stroke="var(--zinc-950)"
                    />
                  ))}
              </Chart>
            </ResponsiveContainer>
          </div>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-sm bg-accent" />
              Rainfall ({axisUnit})
            </span>
            {recorded.length < 12 && <span>Gaps mean no readings</span>}
          </p>
          <ul aria-label={`Monthly totals for ${year}`} className="sr-only">
            {months.map((m) => (
              <li key={m.name}>
                {m.name} {m.amount == null ? "No readings" : label(m.amount)}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="grid flex-1 place-items-center rounded-lg bg-zinc-900/50 px-5 py-8 text-center text-sm text-zinc-400">
          Monthly totals appear after the first reading.
        </p>
      )}
    </div>
  );
}
