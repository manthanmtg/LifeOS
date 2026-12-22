"use client";

import {
  Area,
  AreaChart,
  usePlotArea,
  ZIndexLayer,
  CartesianGrid,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatMeasure, type Measure, type Report } from "./analytics";

// Use the pointer position itself. The tooltip can lag a frame behind the click,
// and a tap on a touch screen has no preceding hover.
function DayPicker({
  daily,
  day,
  onDay,
}: Pick<Parameters<typeof TrendChart>[0], "daily" | "day" | "onDay">) {
  const plot = usePlotArea();
  if (!plot?.width) return null;
  return (
    <rect
      x={plot.x}
      y={plot.y}
      width={plot.width}
      height={plot.height}
      fill="transparent"
      aria-hidden
      onClick={(event) => {
        const bounds = event.currentTarget.getBoundingClientRect();
        const index = Math.round(
          ((event.clientX - bounds.left) / bounds.width) * (daily.length - 1),
        );
        const point = daily[index];
        if (point) onDay(day === point.date ? null : point.date);
      }}
    />
  );
}

export default function TrendChart({
  daily,
  previous,
  day,
  onDay,
  measure,
  split,
  showCli,
  label,
}: {
  daily: Report["daily"];
  previous?: Report["daily"];
  day: number | null;
  onDay: (date: number | null) => void;
  measure: Measure;
  split: boolean;
  showCli: boolean;
  label: string;
}) {
  const data = daily.map((day, i) => ({
    previous: previous?.[i].all[measure],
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
    : [
        ...(previous
          ? [{ key: "previous", name: "Previous", color: "var(--zinc-500)" }]
          : []),
        { key: "total", name: label, color: "var(--accent)" },
      ];
  const highlight =
    day === null
      ? data.reduce((a, b) => ((b.total ?? 0) > (a.total ?? 0) ? b : a))
      : data[daily.findIndex((d) => d.date === day)];
  return (
    <ResponsiveContainer
      width="100%"
      height="100%"
      initialDimension={{ width: 320, height: 208 }}
    >
      <AreaChart
        data={data}
        style={{ cursor: "crosshair" }}
        margin={{ top: 16, right: 24, bottom: 0, left: 0 }}
        aria-label={`Daily ${label.toLowerCase()}`}
      >
        <defs>
          <linearGradient id="analyticsFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.35} />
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
          stroke="var(--zinc-400)"
          fontSize={12}
          tickLine={false}
          axisLine={false}
          tickMargin={9}
          minTickGap={26}
          interval="preserveStartEnd"
        />
        <YAxis
          stroke="var(--zinc-400)"
          fontSize={12}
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
          isAnimationActive={false}
          labelFormatter={(name, items) => {
            const i = data.findIndex((d) => d.day === name);
            const prior = previous?.[i];
            return prior && items.length
              ? name + " vs " + prior.displayDate
              : name;
          }}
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
        {highlight && day !== null && (
          <ReferenceLine
            x={highlight.day}
            stroke="var(--accent)"
            strokeDasharray="4 3"
          />
        )}
        {!split &&
          highlight?.total != null &&
          (day !== null || highlight.total > 0) && (
            <ReferenceDot
              x={highlight.day}
              y={highlight.total}
              r={5}
              strokeWidth={2}
              stroke="var(--surface)"
              fill="var(--accent)"
            />
          )}
        {series.map((s) => (
          <Area
            key={s.key}
            type="monotone"
            dataKey={s.key}
            name={s.name}
            stroke={s.color}
            strokeWidth={s.key === "previous" ? 1.6 : 2.5}
            strokeDasharray={
              s.key === "previous"
                ? "4 5"
                : s.key === "public"
                  ? "5 3"
                  : s.key === "cli"
                    ? "2 3"
                    : undefined
            }
            dot={
              measure === "duration" ||
              measure === "latency" ||
              data.length <= 7
                ? { r: 3, fill: s.color, stroke: "var(--surface)" }
                : false
            }
            fill={s.key === "total" ? "url(#analyticsFill)" : "none"}
            fillOpacity={1}
            isAnimationActive={false}
          />
        ))}
        <ZIndexLayer zIndex={2000}>
          <DayPicker daily={daily} day={day} onDay={onDay} />
        </ZIndexLayer>
      </AreaChart>
    </ResponsiveContainer>
  );
}
