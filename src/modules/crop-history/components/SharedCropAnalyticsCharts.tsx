"use client";

import { useId, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import type { Figure, SharedPeriod } from "../lib/shared-view";
import { formatCalcValue, formatNum } from "../lib/period-data";
import { formatAxisTick } from "../lib/analytics-format";

type MetricSeries = {
  key: string;
  name: string;
  unit?: string;
  format: "number" | "currency" | "percentage";
  pick: (period: SharedPeriod) => Figure | null | undefined;
};

const AREA_STROKES = [
  "var(--success-muted)",
  "var(--accent)",
  "var(--warning-muted)",
  "var(--danger-muted)",
  "var(--zinc-300)",
  "var(--zinc-500)",
];

function asChartFormat(format?: string): "number" | "currency" | "percentage" {
  if (format === "currency" || format === "percentage") return format;
  return "number";
}

function formatValue(
  value: number,
  format: "number" | "currency" | "percentage",
  unit?: string,
) {
  return formatCalcValue(value, format, unit);
}

function CustomTooltip({
  active,
  payload,
  label,
  format,
  unit,
  suffix = "",
}: {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    color?: string;
    dataKey?: string;
  }>;
  label?: string;
  format: "number" | "currency" | "percentage";
  unit?: string;
  suffix?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div data-chart-tooltip="">
      <p data-tooltip-title="">{label}</p>
      {payload.map((entry, idx) => {
        if (typeof entry.value !== "number" || !Number.isFinite(entry.value)) {
          return null;
        }
        const prefix =
          entry.dataKey === "delta" && entry.value > 0
            ? "+"
            : entry.dataKey === "delta" && entry.value < 0
              ? "−"
              : "";
        const val =
          entry.dataKey === "delta" ? Math.abs(entry.value) : entry.value;
        return (
          <div key={idx} data-tooltip-row="">
            <span
              data-tooltip-dot=""
              style={{
                background: entry.color ?? "var(--success-muted)",
              }}
            />
            <span data-tooltip-name="">{entry.name}</span>
            <strong data-tooltip-val="">
              {prefix}
              {formatValue(val, format, unit)}
              {suffix}
            </strong>
          </div>
        );
      })}
    </div>
  );
}

export function SharedCropAnalyticsCharts({
  periods,
  chronological,
}: {
  periods: SharedPeriod[];
  chronological: boolean;
}) {
  const gradientId = useId();
  const seriesList = useMemo<MetricSeries[]>(() => {
    const first = periods[0];
    if (!first) return [];
    const list: MetricSeries[] = [];
    if (first.yield) {
      list.push({
        key: "yield",
        name: first.yield.name,
        unit: first.yield.unit,
        format: asChartFormat(first.yield.format),
        pick: (p) => p.yield,
      });
    }
    first.calculated.forEach((fig, idx) => {
      if (periods.some((p) => p.calculated[idx]?.value != null)) {
        list.push({
          key: `calc:${idx}`,
          name: fig.name,
          unit: fig.unit,
          format: asChartFormat(fig.format),
          pick: (p) => p.calculated[idx],
        });
      }
    });
    first.summary.forEach((fig, idx) => {
      if (periods.some((p) => p.summary[idx]?.value != null)) {
        list.push({
          key: `summary:${idx}`,
          name: fig.name,
          unit: fig.unit,
          format: asChartFormat(fig.format),
          pick: (p) => p.summary[idx],
        });
      }
    });
    first.totals.forEach((fig, idx) => {
      if (fig === first.yield) return;
      if (periods.some((p) => p.totals[idx]?.value != null)) {
        list.push({
          key: `total:${idx}`,
          name: fig.name + (fig.average ? " (avg)" : " (total)"),
          unit: fig.unit,
          format: asChartFormat(fig.format),
          pick: (p) => p.totals[idx],
        });
      }
    });
    return list;
  }, [periods]);

  const [selectedKey, setSelectedKey] = useState<string>(
    seriesList[0]?.key ?? "",
  );
  const metric =
    seriesList.find((s) => s.key === selectedKey) ?? seriesList[0] ?? null;

  const [highlightedArea, setHighlightedArea] = useState<number | null>(null);

  if (!metric) {
    return (
      <section data-state-card="">
        <p data-muted="">No numeric figures are available to graph yet.</p>
      </section>
    );
  }

  const points = periods.map((p) => {
    const fig = metric.pick(p);
    return {
      label: p.label,
      value: fig?.value ?? null,
      display: fig?.display ?? null,
    };
  });
  const recorded = points.filter(
    (pt): pt is { label: string; value: number; display: string | null } =>
      pt.value !== null && Number.isFinite(pt.value),
  );
  const average = recorded.length
    ? recorded.reduce((sum, pt) => sum + pt.value, 0) / recorded.length
    : null;
  const latestPoint = recorded.at(-1) ?? null;
  const previousPoint = recorded.length >= 2 ? recorded.at(-2)! : null;
  const bestPoint = recorded.length
    ? recorded.reduce((best, pt) => (pt.value > best.value ? pt : best))
    : null;

  const latestDelta =
    latestPoint && previousPoint
      ? latestPoint.value - previousPoint.value
      : null;
  const deltaDirection =
    latestDelta === null
      ? null
      : formatNum(Math.abs(latestDelta)) === "0"
        ? ("same" as const)
        : latestDelta > 0
          ? ("up" as const)
          : ("down" as const);
  const DeltaIcon =
    deltaDirection === "up"
      ? ArrowUpRight
      : deltaDirection === "down"
        ? ArrowDownRight
        : Minus;

  const trendData = points.map((pt) => ({
    label: pt.label,
    value: pt.value,
    avg: average,
  }));

  const growthData = recorded.slice(1).map((pt, idx) => {
    const prev = recorded[idx];
    const delta = pt.value - prev.value;
    return {
      label: pt.label,
      vs: `${pt.label} vs ${prev.label}`,
      delta,
    };
  });

  const secondaryHighlight = (() => {
    if (metric.key === "yield") {
      const calc = seriesList.find((s) => s.key.startsWith("calc:"));
      if (calc) {
        const latestPeriod = periods.at(-1);
        const fig = latestPeriod ? calc.pick(latestPeriod) : null;
        if (fig?.display) {
          return {
            label: `${calc.name} (${latestPeriod?.label})`,
            value: fig.display,
          };
        }
      }
    }
    return {
      label: "Seasons recorded",
      value: `${recorded.length} of ${periods.length}`,
    };
  })();

  const areaNames = periods[0]?.areas.map((a) => a.name) ?? [];
  const hasAreaYield =
    Boolean(periods[0]?.yield) &&
    areaNames.length > 1 &&
    periods.some((p) => p.areas.some((a) => a.yield?.value != null));

  const areaComparisonData = hasAreaYield
    ? areaNames.map((areaName, areaIdx) => {
        const areaValues = periods
          .map((p) => p.areas[areaIdx]?.yield?.value ?? null)
          .filter((v): v is number => v !== null && Number.isFinite(v));
        const latestVal = periods.at(-1)?.areas[areaIdx]?.yield?.value ?? null;
        const avgVal = areaValues.length
          ? areaValues.reduce((sum, v) => sum + v, 0) / areaValues.length
          : null;
        return {
          name: areaName,
          latest: latestVal,
          average: avgVal,
        };
      })
    : [];

  const areaTrendData =
    hasAreaYield && periods.length >= 2 && areaNames.length <= 6
      ? periods.map((p) => {
          const row: Record<string, string | number | null> = {
            label: p.label,
          };
          p.areas.forEach((a, idx) => {
            row[`area_${idx}`] = a.yield?.value ?? null;
          });
          return row;
        })
      : [];

  const yieldFormat = asChartFormat(periods[0]?.yield?.format);
  const yieldUnit = periods[0]?.yield?.unit;
  const tickMetric = {
    key: metric.key,
    id: metric.key,
    name: metric.name,
    unit: metric.unit,
    format: metric.format,
    group: "source" as const,
  };
  const yieldTickMetric = {
    key: "yield",
    id: "yield",
    name: periods[0]?.yield?.name ?? "Yield",
    unit: yieldUnit,
    format: yieldFormat,
    group: "source" as const,
  };

  return (
    <>
      {seriesList.length > 1 && (
        <div role="group" aria-label="Choose metric" data-metric-pills="">
          {seriesList.map((s) => (
            <button
              key={s.key}
              type="button"
              aria-pressed={s.key === metric.key}
              data-metric-pill=""
              onClick={() => setSelectedKey(s.key)}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}

      <section aria-label="Analytics highlights" data-analytics-kpis="">
        <div data-kpi-tile="">
          <span data-kpi-label="">
            Latest {latestPoint ? `(${latestPoint.label})` : ""}
          </span>
          <strong data-kpi-big="">
            {latestPoint
              ? formatValue(latestPoint.value, metric.format, metric.unit)
              : "No data"}
          </strong>
          {deltaDirection && latestDelta !== null && (
            <span data-delta={deltaDirection} data-kpi-delta="">
              <DeltaIcon aria-hidden="true" />
              {deltaDirection === "same"
                ? `Same as ${previousPoint?.label}`
                : `${deltaDirection === "up" ? "+" : "−"}${formatValue(Math.abs(latestDelta), metric.format, metric.unit)} vs ${previousPoint?.label}`}
            </span>
          )}
        </div>
        <div data-kpi-tile="">
          <span data-kpi-label="">{periods.length}-season average</span>
          <strong data-kpi-big="">
            {average !== null
              ? formatValue(average, metric.format, metric.unit)
              : "No data"}
          </strong>
          <span data-kpi-sub="">
            Across {recorded.length} recorded{" "}
            {recorded.length === 1 ? "season" : "seasons"}
          </span>
        </div>
        <div data-kpi-tile="">
          <span data-kpi-label="">Best season</span>
          <strong data-kpi-big="">
            {bestPoint
              ? formatValue(bestPoint.value, metric.format, metric.unit)
              : "No data"}
          </strong>
          {bestPoint && <span data-kpi-sub="">Season {bestPoint.label}</span>}
        </div>
        <div data-kpi-tile="">
          <span data-kpi-label="">{secondaryHighlight.label}</span>
          <strong data-kpi-big="">{secondaryHighlight.value}</strong>
          <span data-kpi-sub="">Selected window</span>
        </div>
      </section>

      <section data-chart-card="">
        <div data-section-head="">
          <div>
            <h2>{metric.name} trend</h2>
            <p data-muted="">
              {periods.length === 1
                ? "Showing 1 saved season"
                : `${periods[0].label} to ${periods.at(-1)?.label}`}
            </p>
          </div>
          {average !== null && (
            <span data-pill="">
              Avg: {formatValue(average, metric.format, metric.unit)}
            </span>
          )}
        </div>
        {recorded.length === 0 ? (
          <p data-muted="">
            No values recorded for {metric.name} in these seasons.
          </p>
        ) : (
          <div
            data-chart-box=""
            role="img"
            aria-label={`${metric.name} trend across ${periods.length} seasons`}
          >
            <ResponsiveContainer
              width="100%"
              height="100%"
              minWidth={0}
              initialDimension={{ width: 320, height: 200 }}
            >
              <AreaChart
                data={trendData}
                margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="5%"
                      stopColor="var(--success-muted)"
                      stopOpacity={0.28}
                    />
                    <stop
                      offset="95%"
                      stopColor="var(--success-muted)"
                      stopOpacity={0.02}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  stroke="var(--zinc-700)"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "var(--zinc-400)", fontSize: 12 }}
                  axisLine={{ stroke: "var(--zinc-700)" }}
                  tickLine={false}
                  interval="preserveStartEnd"
                />
                <YAxis
                  width={54}
                  tick={{ fill: "var(--zinc-400)", fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => formatAxisTick(Number(v), tickMetric)}
                />
                <Tooltip
                  content={
                    <CustomTooltip format={metric.format} unit={metric.unit} />
                  }
                />
                {average !== null && (
                  <Area
                    type="linear"
                    dataKey="avg"
                    name="Window avg"
                    stroke="var(--zinc-400)"
                    strokeWidth={1.5}
                    strokeDasharray="5 5"
                    fill="none"
                    dot={false}
                    activeDot={false}
                    isAnimationActive={false}
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="value"
                  name={metric.name}
                  stroke="var(--success-muted)"
                  strokeWidth={2.75}
                  fill={`url(#${gradientId})`}
                  dot={{ r: 4, fill: "var(--background)", strokeWidth: 2.5 }}
                  activeDot={{ r: 6, fill: "var(--success-muted)" }}
                  connectNulls
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {growthData.length > 0 && (
        <section data-chart-card="">
          <div data-section-head="">
            <div>
              <h2>Season-to-season change</h2>
              <p data-muted="">
                {chronological
                  ? "Gain or drop compared with the previous season"
                  : "Change from the prior shown season"}
              </p>
            </div>
          </div>
          <div
            data-chart-box="compact"
            role="img"
            aria-label={`Season-to-season change for ${metric.name}`}
          >
            <ResponsiveContainer
              width="100%"
              height="100%"
              minWidth={0}
              initialDimension={{ width: 320, height: 200 }}
            >
              <BarChart
                data={growthData}
                margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
              >
                <CartesianGrid
                  stroke="var(--zinc-700)"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "var(--zinc-400)", fontSize: 12 }}
                  axisLine={{ stroke: "var(--zinc-700)" }}
                  tickLine={false}
                  interval="preserveStartEnd"
                />
                <YAxis
                  width={54}
                  tick={{ fill: "var(--zinc-400)", fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => formatAxisTick(Number(v), tickMetric)}
                />
                <Tooltip
                  content={
                    <CustomTooltip format={metric.format} unit={metric.unit} />
                  }
                />
                <Bar dataKey="delta" name="Change" radius={[6, 6, 6, 6]}>
                  {growthData.map((entry, idx) => (
                    <Cell
                      key={idx}
                      fill={
                        entry.delta >= 0
                          ? "var(--success-muted)"
                          : "var(--danger-muted)"
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {areaComparisonData.length > 0 && (
        <section data-chart-card="">
          <div data-section-head="">
            <div>
              <h2>Area comparison</h2>
              <p data-muted="">
                Latest season ({periods.at(-1)?.label}) vs {periods.length}
                -season average
              </p>
            </div>
            <div data-chart-legend="">
              <span>
                <i style={{ background: "var(--success-muted)" }} /> Latest
              </span>
              <span>
                <i style={{ background: "var(--zinc-500)" }} /> Average
              </span>
            </div>
          </div>
          <div
            data-chart-box="areas"
            style={{
              height: `${Math.max(190, areaComparisonData.length * 54)}px`,
            }}
            role="img"
            aria-label="Latest vs average yield by area"
          >
            <ResponsiveContainer
              width="100%"
              height="100%"
              minWidth={0}
              initialDimension={{ width: 320, height: 200 }}
            >
              <BarChart
                data={areaComparisonData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
              >
                <CartesianGrid
                  stroke="var(--zinc-700)"
                  strokeDasharray="3 3"
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  tick={{ fill: "var(--zinc-400)", fontSize: 12 }}
                  axisLine={{ stroke: "var(--zinc-700)" }}
                  tickLine={false}
                  tickFormatter={(v) =>
                    formatAxisTick(Number(v), yieldTickMetric)
                  }
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={84}
                  tick={{ fill: "var(--zinc-200)", fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  content={
                    <CustomTooltip format={yieldFormat} unit={yieldUnit} />
                  }
                />
                <Bar
                  dataKey="latest"
                  name={`Latest (${periods.at(-1)?.label})`}
                  fill="var(--success-muted)"
                  radius={[0, 6, 6, 0]}
                  barSize={14}
                />
                <Bar
                  dataKey="average"
                  name={`${periods.length}-season avg`}
                  fill="var(--zinc-500)"
                  radius={[0, 6, 6, 0]}
                  barSize={14}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {areaTrendData.length > 0 && (
            <div data-area-trend-block="">
              <div data-section-head="">
                <h3>Area trends</h3>
                <div data-metric-pills="">
                  {areaNames.map((areaName, idx) => {
                    const color = AREA_STROKES[idx % AREA_STROKES.length];
                    const active =
                      highlightedArea === null || highlightedArea === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        data-area-chip=""
                        aria-pressed={highlightedArea === idx}
                        style={{ opacity: active ? 1 : 0.45 }}
                        onClick={() =>
                          setHighlightedArea((cur) =>
                            cur === idx ? null : idx,
                          )
                        }
                      >
                        <i style={{ background: color }} />
                        <span>{areaName}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div
                data-chart-box="compact"
                role="img"
                aria-label="Area yield trends over time"
              >
                <ResponsiveContainer
                  width="100%"
                  height="100%"
                  minWidth={0}
                  initialDimension={{ width: 320, height: 200 }}
                >
                  <AreaChart
                    data={areaTrendData}
                    margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid
                      stroke="var(--zinc-700)"
                      strokeDasharray="3 3"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: "var(--zinc-400)", fontSize: 12 }}
                      axisLine={{ stroke: "var(--zinc-700)" }}
                      tickLine={false}
                      interval="preserveStartEnd"
                    />
                    <YAxis
                      width={54}
                      tick={{ fill: "var(--zinc-400)", fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) =>
                        formatAxisTick(Number(v), yieldTickMetric)
                      }
                    />
                    <Tooltip
                      content={
                        <CustomTooltip format={yieldFormat} unit={yieldUnit} />
                      }
                    />
                    {areaNames.map((areaName, idx) => {
                      const color = AREA_STROKES[idx % AREA_STROKES.length];
                      const dimmed =
                        highlightedArea !== null && highlightedArea !== idx;
                      return (
                        <Area
                          key={idx}
                          type="monotone"
                          dataKey={`area_${idx}`}
                          name={areaName}
                          stroke={color}
                          strokeWidth={dimmed ? 1.5 : 2.5}
                          strokeOpacity={dimmed ? 0.25 : 1}
                          fill="none"
                          dot={dimmed ? false : { r: 3 }}
                          connectNulls
                        />
                      );
                    })}
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </section>
      )}
    </>
  );
}
