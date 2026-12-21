"use client";
import { useState } from "react";
import type { AreaDef } from "../AdminView";
import type { Cell, Metric } from "../lib/analytics-data";
import { formatMetric } from "../lib/analytics-format";

export type AreaRow = {
  area: AreaDef;
  index: number;
  current?: Cell;
  previous?: Cell;
};
const palette = [
  "var(--color-success-muted)",
  "var(--color-success)",
  "var(--color-warning)",
  "var(--color-accent)",
  "var(--color-zinc-400)",
  "var(--color-danger)",
];

export function AreaShare({
  rows,
  metric,
  onInspect,
}: {
  rows: AreaRow[];
  metric: Metric;
  onInspect: (id: string) => void;
}) {
  const [focus, setFocus] = useState<string>();
  const total = rows.reduce((sum, item) => sum + (item.current?.value ?? 0), 0);
  const active = rows.find(
    (item) => item.area.id === focus && item.current?.value != null,
  );
  const share = (row: AreaRow) =>
    row.current?.value == null
      ? "—"
      : (100 * (row.current.value / total)).toFixed(1) + "%";
  const segments = rows.map(({ index, area, current }, i) => {
    const start =
      (rows
        .slice(0, i)
        .reduce((sum, row) => sum + (row.current?.value ?? 0), 0) /
        total) *
      100;
    const length = ((current?.value ?? 0) / total) * 100;
    const gap = length < 100 ? Math.min(length / 4, 0.8) : 0;
    return length > 0 ? (
      <circle
        key={area.id}
        cx="90"
        cy="90"
        r="75"
        pathLength="100"
        fill="none"
        stroke={palette[index % palette.length]}
        strokeWidth={active?.area.id === area.id ? 22 : 17}
        strokeDasharray={
          String(length - gap) + " " + String(100 - length + gap)
        }
        strokeDashoffset={-start}
        opacity={!active || active.area.id === area.id ? 1 : 0.32}
        transform="rotate(-90 90 90)"
        onMouseEnter={() => setFocus(area.id)}
        onMouseLeave={() => setFocus(undefined)}
      />
    ) : null;
  });
  return (
    <div className="grid items-center gap-3 @min-[520px]:grid-cols-[2fr_3fr]">
      <div className="relative mx-auto w-44 max-w-full">
        <svg viewBox="0 0 180 180" aria-hidden="true" className="w-full">
          {segments}
        </svg>
        <div className="pointer-events-none absolute inset-[18%] flex flex-col items-center justify-center text-center [overflow-wrap:anywhere]">
          <b className="max-w-full text-xl tracking-tight text-zinc-50">
            {active ? share(active) : formatMetric(total, metric)}
          </b>
          <span className="max-w-full text-xs text-zinc-400">
            {active?.area.name ??
              (rows.some((r) => r.current?.value == null)
                ? "Recorded"
                : "Total")}
          </span>
        </div>
      </div>
      <div className="min-w-0 divide-y divide-zinc-800/60">
        {rows.map((row) => (
          <button
            key={row.area.id}
            type="button"
            onClick={() => onInspect(row.area.id)}
            onMouseEnter={() => setFocus(row.area.id)}
            onMouseLeave={() => setFocus(undefined)}
            onFocus={() => setFocus(row.area.id)}
            onBlur={() => setFocus(undefined)}
            title={"View history for " + row.area.name}
            className="grid min-h-11 w-full grid-cols-[auto_1fr_auto_3.25rem] items-center gap-2 rounded-md text-left text-xs tabular-nums hover:bg-zinc-800/60 focus-visible:outline-success [overflow-wrap:anywhere]"
          >
            <span
              aria-hidden="true"
              className="size-2.5 rounded-full"
              style={{ background: palette[row.index % palette.length] }}
            />
            <span className="text-zinc-200">{row.area.name}</span>
            <b className="font-semibold text-zinc-100">
              {row.current?.value != null
                ? formatMetric(row.current.value, metric)
                : "—"}
            </b>
            <span className="text-right text-zinc-400">{share(row)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
