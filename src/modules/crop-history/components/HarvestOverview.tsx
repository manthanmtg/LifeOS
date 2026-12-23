"use client";

import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  CalendarDays,
  Check,
  ChevronRight,
  Funnel,
  Lock,
  MapPin,
  X,
} from "lucide-react";
import { useUnsavedChanges, confirmDiscard } from "@/hooks/useUnsavedChanges";
import { useModuleSettings } from "@/hooks/useModuleSettings";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import Dialog from "@/components/ui/Dialog";
import { cn } from "@/lib/utils";
import { revealSelection } from "./CropArtwork";
import type { RenderQuickEdit } from "./QuickEdit";
import type { AreaDef, CropConfig, SourceFieldDef } from "../AdminView";
import type { Period, Cell, Metric } from "../lib/analytics-data";
import { formatMetric } from "../lib/analytics-format";
import { formatCalcValue, type PeriodData } from "../lib/period-data";

function growth(current?: Cell, previous?: Cell) {
  if (
    current?.status !== "recorded" ||
    previous?.status !== "recorded" ||
    current.value == null ||
    previous.value == null ||
    previous.value <= 0
  )
    return null;
  const value = (current.value / previous.value - 1) * 100;
  return Number.isFinite(value) ? value : null;
}

function Spark({ values }: { values: (number | null)[] }) {
  const valid = values.filter(
    (v): v is number => v !== null && Number.isFinite(v),
  );
  if (valid.length < 2) return null;
  const min = Math.min(...valid),
    max = Math.max(...valid),
    range = max - min;
  if (!Number.isFinite(range)) return null;
  const points = values.map((v, i) =>
    v == null
      ? null
      : [
          (i / (values.length - 1)) * 96 + 2,
          32 - (28 * (v - min)) / (range || 1),
        ],
  );
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 36"
      className="mt-1 h-7 w-full max-w-28 text-success sm:h-10 xl:mt-0 xl:w-1/3"
    >
      <path
        d={points
          .map((p, i) => (p ? (points[i - 1] ? "L" : "M") + p.join(",") : ""))
          .join(" ")}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {points.at(-1) && (
        <circle
          cx={points.at(-1)?.[0]}
          cy={points.at(-1)?.[1]}
          fill="currentColor"
          r="2.5"
        />
      )}
    </svg>
  );
}
export function SeasonSummary({
  periods,
  primary,
  revenue,
  season,
  choose,
}: {
  periods: Period[];
  primary?: Metric;
  revenue?: Metric;
  season?: string;
  choose?: (name: string) => void;
}) {
  const current = periods.find((p) => p.label === season) ?? periods.at(-1);
  if (!current || (!primary && !revenue)) return null;
  const history = periods.slice(0, periods.indexOf(current) + 1),
    prev = history.at(-2);
  const key = primary?.key;
  const delta = (p: Period, i: number) =>
    key ? growth(p.cells.get(key), history[i - 1]?.cells.get(key)) : null;
  const change = delta(current, history.length - 1);
  return (
    <section
      aria-label="Season summary"
      className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900"
    >
      <div className="flex items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-950/40 p-1 sm:pl-4">
        <h2 className="hidden shrink-0 items-center gap-2 text-sm font-medium text-zinc-300 sm:flex">
          <CalendarDays className="size-4" />
          Season summary
        </h2>
        <div className="relative flex min-w-0 gap-1 overflow-x-auto overscroll-x-contain [scrollbar-width:thin]">
          {[...periods].reverse().map((p) => (
            <button
              key={p.label}
              ref={p === current ? revealSelection : undefined}
              type="button"
              onClick={() => choose?.(p.label)}
              aria-pressed={p === current}
              className="inline-flex min-h-11 max-w-full flex-none items-center justify-center gap-1 rounded-xl px-3 focus-visible:-outline-offset-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800 aria-pressed:bg-success/15 aria-pressed:ring-1 aria-pressed:ring-inset aria-pressed:ring-success/25 aria-pressed:text-zinc-50 [overflow-wrap:anywhere]"
            >
              {p.label}
              {key && p.cells.get(key)?.status === "partial" && (
                <span
                  aria-label="Partial"
                  className="size-1.5 rounded-full bg-warning"
                />
              )}
            </button>
          ))}
        </div>
      </div>
      <div
        aria-live="polite"
        className={cn(
          "grid divide-x divide-zinc-800 py-4",
          primary && revenue
            ? "grid-cols-3"
            : primary
              ? "grid-cols-2"
              : "grid-cols-1",
        )}
      >
        {[primary, revenue].map((metric) => {
          if (!metric) return null;
          const cell = current.cells.get(metric.key);
          return (
            <SummaryItem
              key={metric.key}
              label={
                metric === primary
                  ? metric.aggregation === "Average"
                    ? "Average yield"
                    : "Total yield"
                  : metric.name
              }
              value={
                cell?.value == null ? "—" : formatMetric(cell.value, metric)
              }
              detail={
                cell?.status === "partial"
                  ? cell.recorded == null
                    ? "Partial estimate"
                    : cell.recorded + " of " + cell.total + " areas"
                  : metric === primary
                    ? metric.name
                    : current.label
              }
              values={history.map((p) => {
                const c = p.cells.get(metric.key);
                return c?.status === "recorded" ? c.value : null;
              })}
            />
          );
        })}
        {primary && (
          <SummaryItem
            label="Yield growth"
            value={
              change == null
                ? "—"
                : (change > 0 ? "+" : "") + change.toFixed(1) + "%"
            }
            detail={change != null ? "vs " + prev?.label : "No comparison"}
            values={history.map(delta)}
            negative={change != null && change < 0}
          />
        )}
      </div>
    </section>
  );
}
function SummaryItem({
  label,
  value,
  detail,
  values,
  negative,
}: {
  label: string;
  value: string;
  detail: string;
  values: (number | null)[];
  negative?: boolean;
}) {
  return (
    <div className="min-w-0 px-2 sm:px-5 xl:flex xl:items-center xl:justify-between">
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <p className="text-xs font-medium text-zinc-300 sm:text-sm">{label}</p>
        <p
          className={cn(
            "my-1 text-base font-bold tracking-tight tabular-nums sm:text-2xl lg:text-3xl",
            negative ? "text-danger" : "text-zinc-50",
          )}
        >
          {value}
        </p>
        <p className="text-xs text-zinc-400">{detail}</p>
      </div>
      <Spark values={values} />
    </div>
  );
}

interface Column {
  id: string;
  label: string;
  area?: AreaDef;
  field?: SourceFieldDef;
  title: string;
  unit?: string;
  read: (value: PeriodData, period?: Period) => string;
}
function display(value: unknown) {
  return typeof value === "number"
    ? value.toLocaleString("en-IN", { maximumFractionDigits: 10 })
    : String(value ?? "").trim() || "—";
}
function harvestColumns(crop: CropConfig, areas: AreaDef[]): Column[] {
  return [
    ...areas.flatMap((area) =>
      crop.sourceFields.map((f) => ({
        id: JSON.stringify(["area", area.id, f.id]),
        label: area.name + " · " + f.name,
        area,
        field: f,
        title: area.name,
        unit: f.name + (f.unit ? " (" + f.unit + ")" : ""),
        read: (v: PeriodData) => display(v.source_data[area.id]?.[f.id]),
      })),
    ),
    ...crop.summaryFields.map((f) => ({
      id: "summary:" + f.id,
      label: f.name,
      title: f.name,
      unit: f.unit,
      read: (v: PeriodData) => display(v.summary_data[f.id]),
    })),
    ...crop.calculatedFields.map((f) => ({
      id: "calculated:" + f.id,
      label: f.name,
      title: f.name,
      unit: f.unit,
      read: (_: PeriodData, p?: Period) => {
        const c = p?.cells.get("calculated:" + f.id);
        return c?.value == null ? "—" : formatCalcValue(c.value, f.format);
      },
    })),
    {
      id: "notes",
      label: "Notes",
      title: "Notes",
      read: (v: PeriodData) => v.notes || "—",
    },
  ];
}
type DisplaySettings = { hidden: Record<string, string[]> };
const defaults: DisplaySettings = { hidden: {} };
export function HarvestRecords({
  renderQuickEdit,
  crop,
  areas,
  rows,
  open,
  download,
}: {
  crop: CropConfig;
  areas: AreaDef[];
  renderQuickEdit?: RenderQuickEdit;
  rows: {
    name: string;
    record: PeriodData;
    period?: Period;
    locked: boolean;
    draft: boolean;
  }[];
  open: (name: string) => void;
  download: ReactNode;
}) {
  const { settings, updateSettings, loaded, saving, error, updateResult } =
    useModuleSettings("cropHistoryDisplaySettings", defaults);
  const [draft, setDraft] = useState<string[] | null>(null);
  const [initialHidden, setInitialHidden] = useState<string[]>([]);
  const changed =
    draft !== null &&
    (initialHidden.length !== draft.length ||
      initialHidden.some((id) => !draft.includes(id)));
  useUnsavedChanges(changed);
  if (!loaded)
    return (
      <div className="space-y-2">
        <SkeletonBlock className="h-12" />
        <SkeletonBlock className="h-40" />
      </div>
    );
  const columns = harvestColumns(crop, areas);
  const saved = settings.hidden?.[crop.id];
  const hidden = Array.isArray(saved) ? saved : [];
  const shown = columns.filter((c) => !hidden.includes(c.id));
  const visible = shown.length ? shown : columns;
  const groups: Column[][] = [];
  for (const c of visible) {
    const last = groups.at(-1);
    if (last && c.area && c.area === last[0].area) last.push(c);
    else groups.push([c]);
  }
  const close = () => {
    if (!changed || confirmDiscard()) setDraft(null);
  };
  const save = async () => {
    if (
      changed &&
      draft &&
      (await updateSettings({
        hidden: { ...settings.hidden, [crop.id]: draft },
      }))
    )
      setDraft(null);
  };
  return (
    <section
      aria-label="Harvest records"
      className="@container min-w-0 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-1 px-3 py-2 sm:px-5">
        <h2 className="text-base font-semibold tracking-tight text-zinc-100 sm:text-lg">
          Harvest records{" "}
          <span className="hidden text-xs font-normal text-zinc-400 sm:inline">
            {" "}
            · {rows.length} periods
          </span>
        </h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={
              saving || Boolean(error && updateResult.status === "idle")
            }
            title="Choose columns"
            aria-label="Choose columns"
            className="flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-xl text-sm text-zinc-300 hover:bg-zinc-800"
            onClick={() => {
              const initial = visible === columns ? [] : hidden;
              setInitialHidden(initial);
              setDraft(initial);
            }}
          >
            <Funnel className="size-4" />
            {columns.length > visible.length && columns.length - visible.length}
          </button>
          {download}
        </div>
      </div>
      {error && (
        <p role="alert" className="px-4 pb-2 text-sm text-danger">
          {error}
        </p>
      )}
      {draft &&
        createPortal(
          <Dialog
            isOpen
            onClose={close}
            aria-label="Choose columns"
            className="flex max-h-[85dvh] max-w-md flex-col p-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Choose columns · {crop.name}</h2>
              <button
                type="button"
                className="grid size-11 shrink-0 place-items-center"
                onClick={close}
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="overflow-auto overscroll-contain">
              {columns.map((c) => (
                <label
                  key={c.id}
                  className="flex min-h-11 cursor-pointer items-center justify-between gap-3 border-b border-zinc-800 text-sm"
                >
                  {c.label}
                  <input
                    type="checkbox"
                    className="size-5 shrink-0 accent-success"
                    checked={!draft.includes(c.id)}
                    onChange={(e) =>
                      setDraft(
                        e.target.checked
                          ? draft.filter((id) => id !== c.id)
                          : [...draft, c.id],
                      )
                    }
                  />
                </label>
              ))}
            </div>
            {error && (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            )}
            <div className="mt-4 flex items-center justify-between gap-2 text-sm">
              <button
                type="button"
                className="min-h-11 px-2 text-zinc-200"
                onClick={() => setDraft([])}
              >
                Show all
              </button>
              <button
                type="button"
                className="flex min-h-11 items-center gap-2 rounded-xl bg-success/20 px-4 font-semibold disabled:opacity-50"
                disabled={
                  !changed ||
                  saving ||
                  columns.every((c) => draft.includes(c.id))
                }
                onClick={save}
              >
                <Check className="size-4" />
                Save columns
              </button>
            </div>
          </Dialog>,
          document.body,
        )}
      <div className="overflow-x-auto">
        <table className="block w-full text-left text-sm tabular-nums @5xl:table @5xl:text-right">
          <thead className="hidden bg-zinc-950/50 text-xs text-zinc-300 @5xl:table-header-group">
            <tr>
              <th className="sticky left-0 bg-zinc-900 px-4 py-3 text-left">
                Period
              </th>
              {groups.map((g) => (
                <th className="min-w-20 px-2 py-3 font-semibold" key={g[0].id}>
                  {g[0].title}
                  <span className="block text-xs font-normal text-zinc-400">
                    {g
                      .map((c) => c.unit)
                      .filter(Boolean)
                      .join(" / ")}
                  </span>
                </th>
              ))}
              <th aria-label="Open" />
            </tr>
          </thead>
          <tbody className="block @5xl:table-row-group">
            {rows.map(({ name, record, period, locked, draft }) => (
              <tr
                key={name}
                className="relative grid grid-cols-2 gap-x-4 gap-y-3 border-t border-zinc-800 bg-zinc-950/50 px-3 pb-4 @lg:px-4 @2xl:grid-cols-3 @5xl:table-row @5xl:hover:bg-zinc-800/30"
              >
                <th
                  scope="row"
                  className="col-span-full -mx-3 border-b border-zinc-800 bg-zinc-900 px-3 text-left @lg:-mx-4 @lg:px-4 @5xl:sticky @5xl:left-0 @5xl:z-10 @5xl:border-0 @5xl:bg-zinc-900 @5xl:px-4"
                >
                  <button
                    type="button"
                    aria-label={"Open period " + name}
                    className="flex min-h-12 w-full flex-wrap items-center gap-2 text-left text-base @5xl:text-sm font-semibold text-zinc-100 hover:underline @5xl:min-w-24"
                    onClick={(event) => {
                      event.currentTarget.focus({ preventScroll: true });
                      open(name);
                    }}
                  >
                    {name}
                    {locked && (
                      <Lock className="size-3.5" aria-label="Locked" />
                    )}
                    {draft && (
                      <span className="text-xs text-warning">Unsaved</span>
                    )}
                    {period?.duplicate ? (
                      <span className="text-xs text-danger">Duplicate</span>
                    ) : (
                      period &&
                      [...period.cells.values()].some(
                        (c) => c.status === "partial",
                      ) && (
                        <span className="rounded-md bg-warning/15 px-1.5 py-1 text-xs text-zinc-200">
                          Partial
                        </span>
                      )
                    )}
                    <ChevronRight className="ml-auto size-4 @5xl:hidden" />
                  </button>
                </th>
                {groups.map((g) => (
                  <td
                    key={g[0].id}
                    className={cn(
                      "min-w-0 [overflow-wrap:anywhere] @5xl:px-2 @5xl:py-2",
                      g[0].area
                        ? "col-span-full border-b border-zinc-800 pb-2 @lg:col-span-1 @5xl:min-w-28 @5xl:border-0"
                        : g[0].id === "notes"
                          ? cn(
                              "@5xl:min-w-20 @5xl:max-w-56",
                              record.notes && "col-span-full",
                            )
                          : "@5xl:whitespace-nowrap",
                    )}
                  >
                    <span
                      className={cn(
                        "mb-1 block text-xs text-zinc-400 @5xl:hidden",
                        g[0].area &&
                          "flex items-center gap-1.5 font-semibold text-sm text-zinc-100",
                      )}
                    >
                      {g[0].area && (
                        <MapPin
                          aria-hidden="true"
                          className="size-4 shrink-0 text-success-muted"
                        />
                      )}
                      {g[0].title}
                      {!g[0].area && g[0].unit ? " · " + g[0].unit : ""}
                    </span>
                    {g.map((c, i) => (
                      <div
                        key={c.id}
                        className={cn(
                          "flex items-center gap-1.5 @5xl:justify-end",
                          i ? "text-zinc-300 @5xl:text-xs" : "text-zinc-100",
                          c.id ===
                            "calculated:" +
                              crop.analyticsConfig?.revenueFieldId &&
                            "font-semibold text-[color-mix(in_srgb,var(--success-muted)_62%,var(--zinc-50))]",
                        )}
                      >
                        {c.area && (
                          <span className="mr-auto py-1 text-xs text-zinc-400 @5xl:hidden">
                            {c.unit}
                          </span>
                        )}
                        <span
                          className={cn(
                            "min-w-0",
                            c.area &&
                              "text-right font-medium @5xl:whitespace-nowrap",
                          )}
                        >
                          {c.read(record, period)}
                        </span>
                        {c.area &&
                          c.field &&
                          renderQuickEdit?.(name, c.area, c.field, true)}
                      </div>
                    ))}
                  </td>
                ))}
                <td className="hidden @5xl:table-cell">
                  <button
                    type="button"
                    aria-label={"View details for " + name}
                    className="grid size-11 place-items-center text-zinc-300"
                    onClick={(event) => {
                      event.currentTarget.focus({ preventScroll: true });
                      open(name);
                    }}
                  >
                    <ChevronRight className="size-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
