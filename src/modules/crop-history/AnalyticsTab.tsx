"use client";

import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AreaDef, CropConfig, CropRecord } from "./AdminView";
import {
  buildCropAnalyticsModel,
  type Cell,
  type Metric,
  type Period,
} from "./lib/analytics-data";
import {
  cellText,
  deltaText,
  formatAxisTick,
  formatMetric,
} from "./lib/analytics-format";

type Props = {
  crops: CropConfig[];
  activeCrop?: CropConfig;
  records: CropRecord[];
  schedulePeriods: string[];
  areas: AreaDef[];
  setActiveCropId: (id: string) => void;
  settingsError: string | null;
  recordsError: string | null;
  retry: () => void;
  openSettings: () => void;
  openSpreadsheet: () => void;
};
const panel =
  "min-w-0 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 md:p-6";
const control =
  "min-h-11 max-w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-zinc-100 focus-visible:outline-2 focus-visible:outline-accent";
const button =
  "min-h-11 rounded-lg border border-zinc-700 px-3 text-zinc-100 focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-40";

export function AnalyticsTab(props: Props) {
  if (props.settingsError)
    return (
      <div role="alert" className={panel}>
        Crop settings could not be loaded.{" "}
        <button className={button} onClick={() => window.location.reload()}>
          Reload page
        </button>
      </div>
    );
  if (props.recordsError)
    return (
      <div role="alert" className={panel}>
        {props.recordsError}{" "}
        <button className={button} onClick={props.retry}>
          Retry
        </button>
      </div>
    );
  if (!props.activeCrop)
    return (
      <div className={panel}>
        No crops configured.{" "}
        <button className={button} onClick={props.openSettings}>
          Open Settings
        </button>
      </div>
    );
  return (
    <Workspace key={props.activeCrop.id} {...props} crop={props.activeCrop} />
  );
}

function Workspace({
  crop,
  crops,
  records,
  schedulePeriods,
  areas,
  setActiveCropId,
  openSettings,
  openSpreadsheet,
}: Props & { crop: CropConfig }) {
  const model = useMemo(
    () =>
      buildCropAnalyticsModel({
        crop,
        areas,
        records,
        orderedPeriods: schedulePeriods,
      }),
    [crop, areas, records, schedulePeriods],
  );
  const [range, setRange] = useState(6);
  const [chosenPeriod, setChosenPeriod] = useState<string | null>(null);
  const [chosenBaseline, setChosenBaseline] = useState<string | null>(null); // null is automatic; empty means none
  const [chosenMetric, setChosenMetric] = useState<string | null>(null);
  const [areaMode, setAreaMode] = useState(false);
  const [chosenArea, setChosenArea] = useState<string | null>(null);
  const [areaPage, setAreaPage] = useState(0);
  const [trendPage, setTrendPage] = useState<number | null>(null);
  const [areaTrendPage, setAreaTrendPage] = useState<number | null>(null);
  const periods = range === 0 ? model.periods : model.periods.slice(-range);
  const selected =
    periods.find((p) => p.label === chosenPeriod) ?? periods.at(-1);
  const selectedIndex = periods.findIndex((p) => p === selected);
  const earlier = periods.slice(0, selectedIndex);
  const baseline =
    chosenBaseline === ""
      ? undefined
      : (earlier.find((p) => p.label === chosenBaseline) ?? earlier.at(-1));
  const [previousModel, setPreviousModel] = useState(model);
  if (model !== previousModel) {
    setPreviousModel(model);
    if (
      chosenMetric !== null &&
      !model.metrics.some((m) => m.key === chosenMetric)
    )
      setChosenMetric(null);
    if (chosenArea !== null && !areas.some((area) => area.id === chosenArea))
      setChosenArea(null);
    const oldPeriods =
      range === 0 ? previousModel.periods : previousModel.periods.slice(-range);
    const oldSelected =
      oldPeriods.find((p) => p.label === chosenPeriod) ?? oldPeriods.at(-1);
    if (oldSelected?.label !== selected?.label) {
      setTrendPage(null);
      setAreaTrendPage(null);
      setAreaPage(0);
    }
    if (chosenPeriod !== null && !periods.some((p) => p.label === chosenPeriod))
      setChosenPeriod(null);
    if (
      chosenBaseline !== null &&
      chosenBaseline !== "" &&
      !earlier.some((p) => p.label === chosenBaseline)
    )
      setChosenBaseline(null);
  }
  const metric =
    model.metrics.find((m) => m.key === chosenMetric) ??
    model.primary ??
    model.revenue ??
    model.metrics[0];
  const duplicate = model.periods.filter((p) => p.duplicate);
  const primary = model.primary;
  const ranked = areas
    .map((area, index) => ({
      area: {
        ...area,
        name:
          areas.filter((a) => a.name === area.name).length > 1
            ? `${area.name} (${area.id})`
            : area.name,
      },
      index,
      current: selected?.areas.get(`${area.id}\0${primary?.id}`),
      previous: baseline?.areas.get(`${area.id}\0${primary?.id}`),
    }))
    .sort(
      (a, b) =>
        (b.current?.value ?? -Infinity) - (a.current?.value ?? -Infinity) ||
        a.index - b.index,
    );
  const activeArea =
    ranked.find((a) => a.area.id === chosenArea) ??
    ranked.find(
      (a) => a.current?.value !== null && a.current?.value !== undefined,
    ) ??
    ranked[0];
  const reset = () => {
    setRange(6);
    setChosenPeriod(null);
    setChosenBaseline(null);
    setChosenMetric(null);
    setAreaMode(false);
    setChosenArea(null);
    setAreaPage(0);
    setTrendPage(null);
    setAreaTrendPage(null);
  };
  const changePeriod = (value: string) => {
    setChosenPeriod(value);
    const nextIndex = periods.findIndex((p) => p.label === value);
    if (
      chosenBaseline !== null &&
      chosenBaseline !== "" &&
      !periods.slice(0, nextIndex).some((p) => p.label === chosenBaseline)
    )
      setChosenBaseline(null);
    setTrendPage(null);
    setAreaTrendPage(null);
    setAreaPage(0);
  };
  const defaultMetric = model.primary ?? model.revenue ?? model.metrics[0];
  const defaultChanged =
    range !== 6 ||
    selected?.label !== model.periods.at(-1)?.label ||
    (baseline?.label ?? null) !== (model.periods.at(-2)?.label ?? null) ||
    metric?.key !== defaultMetric?.key ||
    areaMode;
  if (!model.periods.length)
    return (
      <div className={panel}>
        <label className="mb-4 grid gap-1">
          Crop
          <select
            className={control}
            value={crop.id}
            onChange={(e) => setActiveCropId(e.target.value)}
          >
            {crops.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        No saved records for {crop.name}.{" "}
        <button className={button} onClick={openSpreadsheet}>
          Open Spreadsheet
        </button>
      </div>
    );
  if (!metric)
    return (
      <div className={panel}>
        <label className="mb-4 grid gap-1">
          Crop
          <select
            className={control}
            value={crop.id}
            onChange={(e) => setActiveCropId(e.target.value)}
          >
            {crops.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        No chartable fields configured.{" "}
        <button className={button} onClick={openSettings}>
          Open Settings
        </button>
      </div>
    );
  const visibleAreaPage = Math.min(
    areaPage,
    Math.max(0, Math.ceil(ranked.length / 8) - 1),
  );
  const top = ranked.filter(
    (a) => a.current?.value !== null && a.current?.value !== undefined,
  );
  const topValue = top[0]?.current?.value;
  const ties = top.filter((a) => a.current?.value === topValue);
  return (
    <div className="space-y-6" style={{ containerType: "inline-size" }}>
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1">
          Crop
          <select
            className={control}
            value={crop.id}
            onChange={(e) => setActiveCropId(e.target.value)}
          >
            {crops.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        {model.periods.length > 6 && (
          <label className="grid gap-1">
            Range
            <select
              className={control}
              value={range}
              onChange={(e) => {
                const nextRange = Number(e.target.value);
                const nextPeriods =
                  nextRange === 0
                    ? model.periods
                    : model.periods.slice(-nextRange);
                const nextSelected =
                  nextPeriods.find((p) => p.label === chosenPeriod) ??
                  nextPeriods.at(-1);
                const nextIndex = nextPeriods.findIndex(
                  (p) => p === nextSelected,
                );
                if (
                  chosenPeriod !== null &&
                  !nextPeriods.some((p) => p.label === chosenPeriod)
                )
                  setChosenPeriod(null);
                if (
                  chosenBaseline !== null &&
                  chosenBaseline !== "" &&
                  !nextPeriods
                    .slice(0, nextIndex)
                    .some((p) => p.label === chosenBaseline)
                )
                  setChosenBaseline(null);
                setRange(nextRange);
                setTrendPage(null);
                setAreaTrendPage(null);
              }}
            >
              <option value={6}>Latest 6</option>
              {model.periods.length > 12 && (
                <option value={12}>Latest 12</option>
              )}
              <option value={0}>All history</option>
            </select>
          </label>
        )}
        <label className="grid gap-1">
          Period
          <select
            className={control}
            value={selected?.label ?? ""}
            onChange={(e) => changePeriod(e.target.value)}
          >
            {periods.map((p) => (
              <option key={p.label}>{p.label}</option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          Compare with
          <select
            className={control}
            disabled={!earlier.length}
            value={baseline?.label ?? ""}
            onChange={(e) => setChosenBaseline(e.target.value)}
          >
            <option value="">None</option>
            {earlier.map((p) => (
              <option key={p.label}>{p.label}</option>
            ))}
          </select>
        </label>
        {defaultChanged && (
          <button className={button} onClick={reset}>
            Reset filters
          </button>
        )}
      </div>
      <p className="sr-only" role="status">
        Reviewing {selected?.label}
        {baseline ? ` compared with ${baseline.label}` : " without comparison"};
        metric {metric.name};{" "}
        {areaMode
          ? `area history for ${activeArea?.area.name ?? "no area"}`
          : "areas by period"}
        .
      </p>
      {duplicate.length > 0 && (
        <p
          role="alert"
          className="rounded-lg border border-warning p-3 text-warning"
        >
          Duplicate records: {duplicate.map((p) => p.label).join(", ")}. Review
          the conflicting records in Spreadsheet.
        </p>
      )}
      <section
        aria-label="Period summary"
        className="grid gap-4 md:grid-cols-3"
      >
        {primary && (
          <Summary
            title={`Recorded ${primary.name} (${primary.aggregation})`}
            metric={primary}
            current={selected?.cells.get(primary.key)}
            previous={baseline?.cells.get(primary.key)}
            baseline={baseline?.label}
          />
        )}
        {model.revenue && (
          <Summary
            title={model.revenue.name}
            metric={model.revenue}
            current={selected?.cells.get(model.revenue.key)}
            previous={baseline?.cells.get(model.revenue.key)}
            baseline={baseline?.label}
          />
        )}
        {primary && (
          <div className={panel}>
            <h2 className="text-zinc-300">Highest recorded area</h2>
            <p className="mt-2 break-all text-2xl font-semibold tabular-nums">
              {top.length
                ? ties.length > 1
                  ? `${ties.length} areas tied`
                  : top[0].area.name
                : "Unavailable"}
            </p>
            <p className="break-all text-zinc-300">
              {topValue !== undefined && topValue !== null
                ? top.every((a) => a.current?.value === 0)
                  ? `All recorded areas at ${formatMetric(0, primary)}`
                  : formatMetric(topValue, primary)
                : "No area values recorded"}
            </p>
          </div>
        )}
      </section>
      <div className="grid min-w-0 gap-6 [@container(min-width:1160px)]:grid-cols-2">
        <section className={panel}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-xl font-semibold">{metric.name} over time</h2>
            <label className="grid gap-1">
              Metric
              <select
                className={control}
                value={metric.key}
                onChange={(e) => setChosenMetric(e.target.value)}
              >
                {(["source", "summary", "calculated"] as const).map((group) => (
                  <optgroup
                    label={
                      group === "source"
                        ? "Per-area rollups"
                        : group === "summary"
                          ? "Period inputs"
                          : "Calculated"
                    }
                    key={group}
                  >
                    {model.metrics
                      .filter((m) => m.group === group)
                      .map((m) => (
                        <option key={m.key} value={m.key}>
                          {m.aggregation ? `${m.aggregation} ` : ""}
                          {m.name}
                          {m.unit && !m.name.includes(`(${m.unit})`)
                            ? ` (${m.unit})`
                            : ""}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </label>
          </div>
          <Trend
            periods={periods}
            selected={selected}
            metric={metric}
            page={trendPage}
            setPage={setTrendPage}
          />
        </section>
        {primary && (
          <section className={panel}>
            <h2 className="text-xl font-semibold">{primary.name} by area</h2>
            <div className="my-4 flex flex-wrap gap-2">
              <button
                className={`${button} aria-pressed:bg-accent/20 aria-pressed:border-accent`}
                aria-pressed={!areaMode}
                onClick={() => setAreaMode(false)}
              >
                By period
              </button>
              <button
                className={`${button} aria-pressed:bg-accent/20 aria-pressed:border-accent`}
                aria-pressed={areaMode}
                onClick={() => setAreaMode(true)}
              >
                Area history
              </button>
            </div>
            {!ranked.length ? (
              <p className="text-zinc-300">
                No areas configured for this crop.
              </p>
            ) : areaMode && activeArea ? (
              <>
                <label className="grid gap-1">
                  Area
                  <select
                    className={control}
                    value={activeArea.area.id}
                    onChange={(e) => setChosenArea(e.target.value)}
                  >
                    {[...ranked]
                      .sort((a, b) => a.index - b.index)
                      .map(({ area: a }) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                  </select>
                </label>
                <Trend
                  periods={periods}
                  selected={selected}
                  metric={primary}
                  areaId={activeArea.area.id}
                  page={areaTrendPage}
                  setPage={setAreaTrendPage}
                />
              </>
            ) : (
              <>
                <p className="text-sm text-zinc-300">
                  {selected?.label}
                  {baseline ? ` / ${baseline.label}` : ""}
                </p>
                <AreaRows
                  rows={ranked}
                  page={visibleAreaPage}
                  metric={primary}
                  baseline={baseline}
                  selectedLabel={selected?.label}
                />
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    className={button}
                    disabled={visibleAreaPage === 0}
                    onClick={() => setAreaPage(visibleAreaPage - 1)}
                  >
                    Earlier areas
                  </button>
                  <span>
                    {Math.min(visibleAreaPage * 8 + 1, ranked.length)}–
                    {Math.min((visibleAreaPage + 1) * 8, ranked.length)} of{" "}
                    {ranked.length}
                  </span>
                  <button
                    className={button}
                    disabled={(visibleAreaPage + 1) * 8 >= ranked.length}
                    onClick={() => setAreaPage(visibleAreaPage + 1)}
                  >
                    Later areas
                  </button>
                </div>
              </>
            )}
          </section>
        )}
      </div>
      <section className={panel}>
        <h2 className="text-xl font-semibold">Period comparison</h2>
        <div
          className="mt-4 overflow-x-auto"
          role="region"
          aria-label="Period comparison table"
          tabIndex={0}
        >
          <table className="w-full text-left">
            <caption className="sr-only">
              Metrics for selected and comparison periods
            </caption>
            <thead>
              <tr>
                <th scope="col">Metric</th>
                <th scope="col">{selected?.label}</th>
                {baseline && (
                  <>
                    <th scope="col">{baseline.label}</th>
                    <th scope="col">Change</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {(["source", "summary", "calculated"] as const).map((group) => (
                <FragmentRows
                  key={group}
                  group={group}
                  metrics={model.metrics.filter((m) => m.group === group)}
                  selected={selected}
                  baseline={baseline}
                />
              ))}
            </tbody>
          </table>
        </div>
        {(selected?.notes || baseline?.notes) && (
          <details className="mt-4">
            <summary className="cursor-pointer">Period notes</summary>
            {[selected, baseline]
              .filter((p) => p?.notes)
              .map((p) => (
                <p
                  key={p!.label}
                  className="mt-2 whitespace-pre-wrap break-words"
                >
                  <strong>{p!.label}: </strong>
                  {p!.notes}
                </p>
              ))}
          </details>
        )}
      </section>
    </div>
  );
}
function Summary({
  title,
  metric,
  current,
  previous,
  baseline,
}: {
  title: string;
  metric: Metric;
  current?: Cell;
  previous?: Cell;
  baseline?: string;
}) {
  return (
    <div className={panel}>
      <h2 className="text-zinc-300">{title}</h2>
      <p className="mt-2 break-all text-2xl font-semibold tabular-nums">
        {current?.value == null ? "Unavailable" : cellText(current, metric)}
      </p>
      <p className="text-zinc-300">
        {current?.value == null
          ? cellText(current, metric)
          : baseline
            ? `${deltaText(current, previous, metric)} vs ${baseline}`
            : ""}
      </p>
    </div>
  );
}
function FragmentRows({
  group,
  metrics,
  selected,
  baseline,
}: {
  group: string;
  metrics: Metric[];
  selected?: Period;
  baseline?: Period;
}) {
  if (!metrics.length) return null;
  return (
    <>
      <tr>
        <th colSpan={baseline ? 4 : 2} className="pt-4 text-zinc-300">
          {group === "source"
            ? "Per-area rollups"
            : group === "summary"
              ? "Period inputs"
              : "Calculated"}
        </th>
      </tr>
      {metrics.map((m) => (
        <tr key={m.key} className="border-t border-zinc-800">
          <th scope="row" className="py-2 pr-4 font-medium">
            {m.aggregation ? `${m.aggregation} ` : ""}
            {m.name}
          </th>
          <td className="p-2 tabular-nums">
            {cellText(selected?.cells.get(m.key), m)}
          </td>
          {baseline && (
            <>
              <td className="p-2 tabular-nums">
                {cellText(baseline.cells.get(m.key), m)}
              </td>
              <td className="p-2 tabular-nums">
                {deltaText(
                  selected?.cells.get(m.key),
                  baseline.cells.get(m.key),
                  m,
                )}
              </td>
            </>
          )}
        </tr>
      ))}
    </>
  );
}
function AreaRows({
  rows,
  page,
  metric,
  baseline,
  selectedLabel,
}: {
  rows: { area: AreaDef; current?: Cell; previous?: Cell }[];
  page: number;
  metric: Metric;
  baseline?: Period;
  selectedLabel?: string;
}) {
  const values = rows
    .flatMap((r) => [r.current?.value, r.previous?.value])
    .filter((v): v is number => v !== null && v !== undefined);
  const min = Math.min(0, ...values),
    max = Math.max(0, ...values);
  // Normalize before subtracting so opposite large finite values cannot overflow.
  const magnitude = Math.max(Math.abs(min), Math.abs(max));
  const scaledMin = magnitude ? min / magnitude : 0;
  const scaledMax = magnitude ? max / magnitude : 0;
  const span = scaledMax - scaledMin;
  const zero = span ? (-scaledMin / span) * 100 : 50;
  return (
    <ul className="space-y-4">
      {rows.slice(page * 8, page * 8 + 8).map((r) => (
        <li key={r.area.id}>
          <strong className="block break-words">{r.area.name}</strong>
          {[r.current, ...(baseline ? [r.previous] : [])].map((cell, i) => (
            <div key={i}>
              <span className="break-all text-sm text-zinc-300">
                {i === 0 ? selectedLabel : baseline?.label}:{" "}
                {cellText(cell, metric)}
              </span>
              <div
                aria-hidden="true"
                className="relative h-3 rounded bg-zinc-800"
              >
                <span
                  className="absolute h-full border-l border-zinc-300"
                  style={{ left: `${zero}%` }}
                />
                {cell?.value !== null && cell?.value !== undefined && (
                  <span
                    className={`absolute top-0 h-full ${i ? "border border-accent" : "bg-accent"}`}
                    style={{
                      left: `${Math.min(zero, span ? ((cell.value / magnitude - scaledMin) / span) * 100 : zero)}%`,
                      width: `${Math.max(0.5, span ? (Math.abs(cell.value / magnitude) / span) * 100 : 0)}%`,
                    }}
                  />
                )}
              </div>
            </div>
          ))}
        </li>
      ))}
    </ul>
  );
}
function Trend({
  periods,
  selected,
  metric,
  areaId,
  page,
  setPage,
}: {
  periods: Period[];
  selected?: Period;
  metric: Metric;
  areaId?: string;
  page: number | null;
  setPage: (n: number | null) => void;
}) {
  const [dataOpen, setDataOpen] = useState(false);
  const selectedIndex = periods.findIndex((p) => p === selected);
  const lastPage = Math.max(0, Math.ceil(periods.length / 12) - 1);
  const currentPage = Math.min(
    page ?? Math.max(0, Math.floor(selectedIndex / 12)),
    lastPage,
  );
  const shown = periods.slice(currentPage * 12, currentPage * 12 + 12);
  const getCell = (p: Period) =>
    areaId ? p.areas.get(`${areaId}\0${metric.id}`) : p.cells.get(metric.key);
  const data = shown.map((p) => ({
    period: p.label,
    value: getCell(p)?.value ?? null,
    status: getCell(p)?.status,
  }));
  return (
    <div className="mt-4 min-w-0">
      <p className="text-sm text-zinc-300">
        {metric.aggregation ? `${metric.aggregation} · ` : ""}
        {metric.unit || metric.format}
        {areaId ? " · area values" : ""}. Gaps indicate unavailable values;
        partial values are labelled in the data table.
        {selected && shown.some((p) => p.label === selected.label)
          ? ` Selected period: ${selected.label}.`
          : ""}
      </p>
      {data.some((d) => d.value !== null) ? (
        <div className="mt-4 h-60 min-w-0 md:h-72">
          <ResponsiveContainer
            width="100%"
            height="100%"
            initialDimension={{ width: 400, height: 240 }}
          >
            <LineChart data={data} margin={{ left: 12, right: 12 }}>
              <CartesianGrid vertical={false} stroke="var(--color-zinc-700)" />
              <XAxis
                dataKey="period"
                tick={{ fill: "var(--color-zinc-300)", fontSize: 12 }}
                minTickGap={35}
                tickFormatter={(value: string) =>
                  value.length > 14 ? `${value.slice(0, 13)}…` : value
                }
              />
              <YAxis
                width={70}
                tick={{ fill: "var(--color-zinc-300)", fontSize: 12 }}
                tickFormatter={(v) => formatAxisTick(v, metric)}
              />
              <Tooltip
                contentStyle={{
                  background: "var(--color-zinc-900)",
                  color: "var(--color-zinc-50)",
                  border: "1px solid var(--color-zinc-700)",
                }}
                formatter={(v, _name, entry) => {
                  const label = (
                    entry.payload as { period?: string } | undefined
                  )?.period;
                  const period = shown.find((item) => item.label === label);
                  return period
                    ? cellText(getCell(period), metric)
                    : typeof v === "number"
                      ? formatMetric(v, metric)
                      : "Unavailable";
                }}
              />
              <ReferenceLine y={0} stroke="var(--color-zinc-500)" />
              {selected && shown.some((p) => p.label === selected.label) && (
                <ReferenceLine
                  x={selected.label}
                  stroke="var(--color-accent)"
                />
              )}
              <Line
                type="linear"
                dataKey="value"
                name={metric.name}
                stroke="var(--color-accent)"
                strokeWidth={3}
                dot={(props: {
                  cx?: number;
                  cy?: number;
                  payload?: { status?: string; period?: string };
                }) => (
                  <circle
                    key={`${props.cx}-${props.cy}`}
                    cx={props.cx}
                    cy={props.cy}
                    r={props.payload?.period === selected?.label ? 6 : 4}
                    stroke="var(--color-accent)"
                    strokeWidth={2}
                    fill={
                      props.payload?.status === "partial"
                        ? "var(--color-zinc-900)"
                        : "var(--color-accent)"
                    }
                  />
                )}
                connectNulls={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="my-6">No values recorded on this page.</p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          className={button}
          disabled={currentPage === 0}
          onClick={() => setPage(currentPage - 1)}
        >
          Earlier
        </button>
        <span>
          Page {currentPage + 1} of {lastPage + 1}
        </span>
        <button
          className={button}
          disabled={currentPage === lastPage}
          onClick={() => setPage(currentPage + 1)}
        >
          Later
        </button>
      </div>
      <details
        className="mt-4"
        onToggle={(event) => setDataOpen(event.currentTarget.open)}
      >
        <summary className="cursor-pointer">View chart data</summary>
        {dataOpen && (
          <table className="mt-2 w-full text-left">
            <caption className="sr-only">{metric.name} chart values</caption>
            <thead>
              <tr>
                <th scope="col">Period</th>
                <th scope="col">Value</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => (
                <tr key={p.label}>
                  <th scope="row">{p.label}</th>
                  <td>{cellText(getCell(p), metric)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </details>
    </div>
  );
}
