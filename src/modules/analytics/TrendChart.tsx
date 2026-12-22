"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatMeasure, type Measure, type Report } from "./analytics";

export default function TrendChart({
  daily,
  measure,
  split,
  showCli,
  label,
}: {
  daily: Report["daily"];
  measure: Measure;
  split: boolean;
  showCli: boolean;
  label: string;
}) {
  const data = daily.map((day) => ({
    day: day.displayDate,
    total: day.all[measure],
    admin: day.admin[measure],
    public: day.public[measure],
    cli: day.cli[measure],
  }));
  const series = split
    ? [
        { key: "admin", name: "Admin", color: "var(--accent)" },
        { key: "public", name: "Public", color: "var(--success)" },
        ...(showCli
          ? [{ key: "cli", name: "CLI", color: "var(--warning)" }]
          : []),
      ]
    : [{ key: "total", name: label, color: "var(--accent)" }];
  return (
    <ResponsiveContainer
      width="100%"
      height="100%"
      initialDimension={{ width: 320, height: 208 }}
    >
      <AreaChart
        data={data}
        margin={{ top: 10, right: 20, bottom: 0, left: 0 }}
        aria-label={`Daily ${label.toLowerCase()}`}
      >
        <defs>
          <linearGradient id="analyticsFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.24} />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity={0.015} />
          </linearGradient>
        </defs>
        <CartesianGrid
          vertical={false}
          stroke="var(--zinc-800)"
          strokeDasharray="3 4"
        />
        <XAxis
          dataKey="day"
          stroke="var(--zinc-500)"
          fontSize={11}
          tickLine={false}
          axisLine={false}
          tickMargin={9}
          minTickGap={26}
          interval="preserveStartEnd"
        />
        <YAxis
          stroke="var(--zinc-500)"
          fontSize={11}
          tickLine={false}
          axisLine={false}
          allowDecimals={false}
          width={measure === "latency" ? 66 : measure === "duration" ? 58 : 42}
          tickFormatter={(n: number) =>
            measure === "duration"
              ? formatMeasure(measure, n).replace(/m 0s$/, "m")
              : formatMeasure(measure, n)
          }
        />
        <Tooltip
          contentStyle={{
            backgroundColor: "var(--surface)",
            border: "1px solid var(--zinc-800)",
            borderRadius: 8,
            fontSize: 12,
            boxShadow: "var(--elevation)",
          }}
          itemStyle={{ fontWeight: 600, color: "var(--zinc-100)" }}
          formatter={(value) => formatMeasure(measure, Number(value))}
          cursor={{ stroke: "var(--zinc-500)", strokeDasharray: "4 3" }}
        />
        {series.map((s) => (
          <Area
            key={s.key}
            type="linear"
            dataKey={s.key}
            name={s.name}
            stroke={s.color}
            strokeWidth={2.25}
            strokeDasharray={
              s.key === "public" ? "5 3" : s.key === "cli" ? "2 3" : undefined
            }
            dot={
              measure === "duration" ||
              measure === "latency" ||
              data.length <= 7
                ? { r: 3, fill: s.color, stroke: "var(--surface)" }
                : false
            }
            fill={split ? "none" : "url(#analyticsFill)"}
            fillOpacity={1}
            isAnimationActive={false}
          />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}
