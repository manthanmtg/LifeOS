"use client";

import { useId, useMemo, useState } from "react";
import {
  BarChart3,
  CalendarDays,
  ChevronDown,
  Coins,
  Layers3,
  MapPin,
  Sprout,
  TrendingUp,
} from "lucide-react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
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
  "min-w-0 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 shadow-sm md:p-6";
const control =
  "min-h-11 min-w-0 max-w-full cursor-pointer rounded-xl border border-zinc-700 bg-zinc-950/70 px-2.5 text-base max-lg:w-full lg:px-3.5 lg:text-sm font-semibold text-zinc-100 shadow-sm transition-colors hover:border-accent/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
const button =
  "min-h-11 cursor-pointer rounded-xl border border-zinc-700 bg-zinc-950/40 px-3.5 text-sm font-semibold text-zinc-200 transition-colors hover:border-accent/50 hover:bg-accent/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40";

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
    <div
      className="space-y-3 lg:space-y-5"
      style={{ containerType: "inline-size" }}
    >
      <div className="relative overflow-hidden rounded-2xl border border-accent/20 bg-gradient-to-r from-accent/15 via-zinc-900 to-zinc-900 px-4 py-3 lg:px-6 lg:py-5">
        <div className="pointer-events-none absolute -right-8 -top-14 size-44 rounded-full bg-accent/10 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-zinc-300">
              <Sprout className="size-4 text-accent" aria-hidden="true" /> Crop
              insights
            </p>
            <h2 className="mt-1.5 break-words text-xl font-semibold tracking-tight text-zinc-50 [overflow-wrap:anywhere] lg:text-3xl">
              {crop.name} <span className="font-normal text-zinc-400">/</span>{" "}
              {selected?.label}
            </h2>
            <p className="mt-1 hidden text-sm text-zinc-300 lg:block">
              A closer look at your recorded season.
            </p>
          </div>
          <div className="hidden items-center gap-2 rounded-full border border-accent/25 lg:flex bg-zinc-950/50 px-3 py-2 text-xs font-semibold text-zinc-200">
            <CalendarDays className="size-4 text-accent" aria-hidden="true" />{" "}
            {model.periods.length} saved{" "}
            {model.periods.length === 1 ? "period" : "periods"}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 items-end gap-2.5 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-3 lg:flex lg:flex-wrap lg:gap-3 lg:p-4">
        <label className="grid min-w-0 gap-1.5 text-xs font-semibold text-zinc-300">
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
          <label className="grid min-w-0 gap-1.5 text-xs font-semibold text-zinc-300">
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
        <label className="grid min-w-0 gap-1.5 text-xs font-semibold text-zinc-300">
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
        <label className="grid min-w-0 gap-1.5 text-xs font-semibold text-zinc-300">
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
        className="grid grid-cols-2 gap-2.5 lg:grid-cols-3 lg:gap-4"
      >
        {primary && (
          <Summary
            title={`Recorded ${primary.name} (${primary.aggregation})`}
            metric={primary}
            current={selected?.cells.get(primary.key)}
            previous={baseline?.cells.get(primary.key)}
            baseline={baseline?.label}
            variant="yield"
          />
        )}
        {model.revenue && (
          <Summary
            title={model.revenue.name}
            metric={model.revenue}
            current={selected?.cells.get(model.revenue.key)}
            previous={baseline?.cells.get(model.revenue.key)}
            baseline={baseline?.label}
            variant="revenue"
          />
        )}
        {primary && (
          <div className="relative min-w-0 overflow-hidden rounded-2xl border border-zinc-800 max-lg:col-span-2 bg-gradient-to-br from-success/10 via-zinc-900 to-zinc-900 p-3.5 shadow-sm lg:p-6">
            <span
              className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-success-muted via-success/60 to-transparent"
              aria-hidden="true"
            />
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.13em] text-zinc-300">
                  Area spotlight
                </p>
                <h2 className="mt-1 text-sm font-medium text-zinc-200">
                  Highest recorded area
                </h2>
              </div>
              <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-success/25 bg-success/15 text-success-muted">
                <MapPin className="size-5" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-2 break-words text-xl font-semibold lg:mt-5 tracking-tight text-zinc-50 [overflow-wrap:anywhere] sm:text-2xl">
              {top.length
                ? ties.length > 1
                  ? `${ties.length} areas tied`
                  : top[0].area.name
                : "Unavailable"}
            </p>
            <p className="mt-1 break-words text-sm font-medium tabular-nums text-zinc-300 [overflow-wrap:anywhere]">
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
        <section className="min-w-0 rounded-2xl border border-accent/20 bg-gradient-to-br from-accent/10 via-zinc-900 to-zinc-900 p-4 shadow-sm md:p-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="hidden size-10 shrink-0 place-items-center rounded-xl border border-accent/25 bg-accent/15 text-accent sm:grid">
                <TrendingUp className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.13em] text-zinc-300">
                  Season trend
                </p>
                <h2 className="mt-0.5 text-xl font-semibold tracking-tight text-zinc-50">
                  {metric.name} over time
                </h2>
              </div>
            </div>
            <label className="grid min-w-0 gap-1.5 text-xs font-semibold text-zinc-300">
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
          <section className="min-w-0 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 shadow-sm md:p-6">
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-success/25 bg-success/15 text-success-muted">
                <Layers3 className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.13em] text-zinc-300">
                  Area breakdown
                </p>
                <h2 className="mt-0.5 text-xl font-semibold tracking-tight text-zinc-50">
                  {primary.name} by area
                </h2>
              </div>
            </div>
            <div className="my-5 inline-flex max-w-full flex-wrap gap-1 rounded-xl border border-zinc-800 bg-zinc-950/70 p-1">
              <button
                className="min-h-10 cursor-pointer rounded-lg px-3.5 text-sm font-semibold text-zinc-300 transition-colors hover:text-zinc-50 focus-visible:outline-2 focus-visible:outline-accent aria-pressed:bg-accent/20 aria-pressed:text-zinc-50"
                aria-pressed={!areaMode}
                onClick={() => setAreaMode(false)}
              >
                By period
              </button>
              <button
                className="min-h-10 cursor-pointer rounded-lg px-3.5 text-sm font-semibold text-zinc-300 transition-colors hover:text-zinc-50 focus-visible:outline-2 focus-visible:outline-accent aria-pressed:bg-accent/20 aria-pressed:text-zinc-50"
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
                <label className="grid min-w-0 gap-1.5 text-xs font-semibold text-zinc-300">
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
                <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-zinc-300">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="size-2 rounded-full bg-accent"
                      aria-hidden="true"
                    />{" "}
                    {selected?.label} recorded
                  </span>
                  {baseline && (
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="size-2 rounded-full border border-success-muted bg-success/20"
                        aria-hidden="true"
                      />{" "}
                      {baseline.label} comparison
                    </span>
                  )}
                </div>
                <AreaRows
                  rows={ranked}
                  page={visibleAreaPage}
                  metric={primary}
                  baseline={baseline}
                  selectedLabel={selected?.label}
                />
                {ranked.length > 8 && (
                  <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-zinc-300">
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
                )}
              </>
            )}
          </section>
        )}
      </div>
      <section className={panel}>
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-accent/25 bg-accent/10 text-accent">
            <BarChart3 className="size-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.13em] text-zinc-300">
              The details
            </p>
            <h2 className="mt-0.5 text-xl font-semibold tracking-tight text-zinc-50">
              Period comparison
            </h2>
          </div>
        </div>
        <div
          className="mt-4 lg:overflow-x-auto"
          role="region"
          aria-label="Period comparison table"
          tabIndex={0}
        >
          <table
            role="table"
            className="w-full text-left text-sm max-lg:block lg:min-w-[32rem]"
          >
            <caption className="sr-only">
              Metrics for selected and comparison periods
            </caption>
            <thead className="border-b border-zinc-800 text-xs uppercase tracking-wide text-zinc-400 max-lg:sr-only">
              <tr className="[&>th]:px-3 [&>th]:py-3">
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
            <tbody role="rowgroup" className="max-lg:block">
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
            <summary className="min-h-11 cursor-pointer py-2">
              Period notes
            </summary>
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
  variant,
}: {
  title: string;
  metric: Metric;
  current?: Cell;
  previous?: Cell;
  baseline?: string;
  variant: "yield" | "revenue";
}) {
  const Icon = variant === "yield" ? Sprout : Coins;
  const coverage =
    current?.status === "partial"
      ? current.recorded !== undefined
        ? `${current.recorded} of ${current.total} areas recorded`
        : "Partial data"
      : null;
  const comparison =
    current?.value == null
      ? cellText(current, metric)
      : baseline
        ? current.status !== "recorded" ||
          !previous ||
          previous.status !== "recorded" ||
          previous.value === null
          ? `Comparison with ${baseline} unavailable: missing or partial data`
          : `${deltaText(current, previous, metric)} vs ${baseline}`
        : null;
  return (
    <div
      className={
        variant === "yield"
          ? "relative min-w-0 overflow-hidden rounded-2xl border border-accent/25 bg-gradient-to-br from-accent/20 via-accent/5 to-zinc-900 p-3.5 shadow-sm lg:p-6"
          : "relative min-w-0 overflow-hidden rounded-2xl border border-zinc-800 bg-gradient-to-br from-zinc-900 via-zinc-900 to-accent/10 p-3.5 shadow-sm lg:p-6"
      }
    >
      <span
        className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-accent via-accent/50 to-transparent"
        aria-hidden="true"
      />
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.13em] text-zinc-300">
            {variant === "yield"
              ? metric.aggregation === "Average"
                ? "Season average"
                : "Season total"
              : "Calculated"}
          </p>
          <h2 className="mt-1 text-sm font-medium text-zinc-200">{title}</h2>
        </div>
        <span className="hidden size-10 shrink-0 place-items-center rounded-xl border border-accent/25 bg-accent/15 text-accent sm:grid">
          <Icon className="size-5" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-2 break-words text-xl lg:mt-5 lg:text-3xl font-semibold tracking-tight tabular-nums text-zinc-50 [overflow-wrap:anywhere]">
        {current?.value == null
          ? "Unavailable"
          : formatMetric(current.value, metric)}
      </p>
      {coverage && (
        <p className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-full border border-warning/30 bg-warning/10 px-2.5 py-1 text-xs font-semibold text-zinc-200">
          <span
            className="size-1.5 shrink-0 rounded-full bg-warning"
            aria-hidden="true"
          />
          {coverage}
        </p>
      )}
      {comparison && (
        <p className="mt-2 text-xs leading-relaxed text-zinc-300 [overflow-wrap:anywhere] lg:text-sm">
          {comparison}
        </p>
      )}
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
      <tr role="row" className="max-lg:block">
        <th
          role="columnheader"
          colSpan={baseline ? 4 : 2}
          className="px-3 pb-2 pt-5 max-lg:px-0 text-xs font-bold uppercase tracking-[0.12em] text-zinc-300"
        >
          {group === "source"
            ? "Per-area rollups"
            : group === "summary"
              ? "Period inputs"
              : "Calculated"}
        </th>
      </tr>
      {metrics.map((m) => (
        <tr
          key={m.key}
          role="row"
          className="border-t border-zinc-800/70 transition-colors hover:bg-accent/5 max-lg:mb-2 max-lg:grid max-lg:grid-cols-2 max-lg:gap-2 max-lg:rounded-xl max-lg:border max-lg:bg-zinc-950/50 max-lg:p-3"
        >
          <th
            scope="row"
            role="rowheader"
            className="px-3 py-3 font-medium text-zinc-100 [overflow-wrap:anywhere] max-lg:col-span-2 max-lg:p-0"
          >
            {m.aggregation ? `${m.aggregation} ` : ""}
            {m.name}
          </th>
          <td
            role="cell"
            className="px-3 py-3 tabular-nums text-zinc-200 [overflow-wrap:anywhere] max-lg:p-0"
          >
            <span
              aria-hidden="true"
              className="block text-xs text-zinc-400 lg:hidden"
            >
              {selected?.label}
            </span>
            {cellText(selected?.cells.get(m.key), m)}
          </td>
          {baseline && (
            <>
              <td
                role="cell"
                className="px-3 py-3 tabular-nums text-zinc-200 [overflow-wrap:anywhere] max-lg:p-0"
              >
                <span
                  aria-hidden="true"
                  className="block text-xs text-zinc-400 lg:hidden"
                >
                  {baseline.label}
                </span>
                {cellText(baseline.cells.get(m.key), m)}
              </td>
              <td
                role="cell"
                className="px-3 py-3 tabular-nums text-zinc-200 [overflow-wrap:anywhere] max-lg:p-0"
              >
                <span
                  aria-hidden="true"
                  className="block text-xs text-zinc-400 lg:hidden"
                >
                  Change
                </span>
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
    <ul className="space-y-3">
      {rows.slice(page * 8, page * 8 + 8).map((r) => (
        <li
          key={r.area.id}
          className="rounded-xl border border-zinc-800 bg-zinc-950/40 p-3.5"
        >
          <strong className="block break-words text-sm font-semibold text-zinc-100">
            {r.area.name}
          </strong>
          {[r.current, ...(baseline ? [r.previous] : [])].map((cell, i) => (
            <div key={i} className="mt-2.5">
              <span className="block break-words text-sm font-medium text-zinc-300 [overflow-wrap:anywhere]">
                {i === 0 ? selectedLabel : baseline?.label}:{" "}
                {cellText(cell, metric)}
              </span>
              <div
                aria-hidden="true"
                className="relative mt-1.5 h-2 overflow-hidden rounded-full bg-zinc-800"
              >
                <span
                  className="absolute h-full border-l border-zinc-300"
                  style={{ left: `${zero}%` }}
                />
                {cell?.value !== null && cell?.value !== undefined && (
                  <span
                    className={`absolute top-0 h-full rounded-full ${i ? "border border-success-muted bg-success/15" : "bg-gradient-to-r from-accent to-accent-hover"}`}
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
  const chartId = useId().replace(/:/g, "");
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
            <ComposedChart data={data} margin={{ left: 12, right: 12 }}>
              <defs>
                <linearGradient id={chartId} x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor="var(--color-accent)"
                    stopOpacity={0.24}
                  />
                  <stop
                    offset="100%"
                    stopColor="var(--color-accent)"
                    stopOpacity={0.01}
                  />
                </linearGradient>
              </defs>
              <CartesianGrid
                vertical={false}
                stroke="var(--color-zinc-700)"
                strokeOpacity={0.35}
              />
              <XAxis
                dataKey="period"
                axisLine={false}
                tickLine={false}
                tickMargin={10}
                tick={{ fill: "var(--color-zinc-300)", fontSize: 12 }}
                minTickGap={35}
                tickFormatter={(value: string) =>
                  value.length > 14 ? `${value.slice(0, 13)}…` : value
                }
              />
              <YAxis
                width={70}
                axisLine={false}
                tickLine={false}
                tick={{ fill: "var(--color-zinc-300)", fontSize: 12 }}
                tickFormatter={(v) => formatAxisTick(v, metric)}
              />
              <Tooltip
                contentStyle={{
                  background: "var(--color-zinc-900)",
                  color: "var(--color-zinc-50)",
                  border: "1px solid var(--color-zinc-700)",
                  borderRadius: "12px",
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
              <Area
                type="linear"
                dataKey="value"
                stroke="none"
                tooltipType="none"
                fill={`url(#${chartId})`}
                connectNulls={false}
                isAnimationActive={false}
              />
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
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="my-6">No values recorded on this page.</p>
      )}
      {lastPage > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-zinc-300">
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
      )}
      <details
        className="group mt-4 border-t border-zinc-800/80 pt-3"
        onToggle={(event) => setDataOpen(event.currentTarget.open)}
      >
        <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-zinc-200 transition-colors hover:text-accent focus-visible:outline-2 focus-visible:outline-accent">
          View chart data{" "}
          <ChevronDown
            className="size-4 text-accent transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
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
