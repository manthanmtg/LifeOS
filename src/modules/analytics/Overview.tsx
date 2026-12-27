"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import {
  Activity,
  Eye,
  MousePointerClick,
  PencilLine,
  ArrowDownRight,
  ArrowUpRight,
  Clock3,
  Layers,
  Users,
  Terminal,
  CircleAlert,
  Timer,
  Split,
  CalendarDays,
  ChevronDown,
  X,
} from "lucide-react";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import { cn } from "@/lib/utils";
import {
  formatMeasure,
  type Measure,
  type Report,
  type Audience,
} from "./analytics";
import { ModuleRanking } from "./Breakdowns";

function TrendChartSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading activity chart"
      aria-busy="true"
      className="flex h-full flex-col justify-between px-3 pb-3 pt-4"
    >
      <div className="flex flex-1 items-end gap-2 border-b border-zinc-800/80 pb-2">
        {[42, 68, 54, 82, 60, 74, 48, 88, 64, 52].map((height, index) => (
          <SkeletonBlock
            key={index}
            className="flex-1 rounded-b-none rounded-t-md"
            style={{ height: `${height}%` }}
          />
        ))}
      </div>
      <div className="mt-2 flex items-center justify-between gap-4">
        <SkeletonBlock className="h-2.5 w-12" />
        <SkeletonBlock className="h-2.5 w-12" />
        <SkeletonBlock className="h-2.5 w-12" />
        <SkeletonBlock className="h-2.5 w-12" />
      </div>
    </div>
  );
}

const TrendChart = dynamic(() => import("./TrendChart"), {
  ssr: false,
  loading: () => <TrendChartSkeleton />,
});

const webMeasures = [
  ["events", "Total events", Activity],
  ["sessions", "Unique sessions", Users],
  ["duration", "Avg. session", Clock3],
  ["modules", "Active modules", Layers],
] as const;
const cliMeasures = [
  ["events", "CLI calls", Terminal],
  ["failures", "Failed calls", CircleAlert],
  ["latency", "Avg. latency", Timer],
  ["modules", "Active modules", Layers],
] as const;

const moduleMeasures = [
  webMeasures[0],
  webMeasures[1],
  ["visits", "Page visits", Eye],
  ["actions", "Total actions", MousePointerClick],
] as const;
const cliModuleMeasures = [
  cliMeasures[0],
  cliMeasures[1],
  cliMeasures[2],
  ["cliWrites", "Write calls", PencilLine],
] as const;

function Sparkline({
  daily,
  measure,
}: {
  daily: Report["daily"];
  measure: Measure;
}) {
  const values = daily.map((d) => d.all[measure]);
  const max = Math.max(...values.map((n) => n ?? 0));
  if (!max) return null;
  return (
    <svg
      aria-hidden
      viewBox="0 0 100 32"
      preserveAspectRatio="none"
      className="h-8 w-full overflow-visible"
    >
      {values.map(
        (value, i) =>
          value !== null && (
            <rect
              key={i}
              x={(100 * i) / values.length}
              width={72 / values.length}
              y={30 - (28 * value) / max}
              height={Math.max(1, (28 * value) / max)}
              rx={Math.min(1, 36 / values.length)}
              fill="currentColor"
              opacity={value === max ? 1 : 0.5 + (0.4 * value) / max}
            />
          ),
      )}
    </svg>
  );
}

function Change({
  current,
  previous,
  measure,
}: {
  current: number | null;
  previous: number | null;
  measure: Measure;
}) {
  if (current === null || previous === null || previous === 0)
    return (
      <span>
        {current === null
          ? "No samples"
          : previous === 0
            ? "Previously " + formatMeasure(measure, previous)
            : "No baseline"}
      </span>
    );
  const delta = ((current - previous) / previous) * 100;
  if (!delta) return <span>Unchanged</span>;
  const Arrow = delta > 0 ? ArrowUpRight : ArrowDownRight;
  const better =
    measure === "failures" || measure === "latency" ? delta < 0 : delta > 0;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 font-semibold",
        better
          ? "text-[color-mix(in_srgb,var(--success)_55%,var(--zinc-50))]"
          : "text-[color-mix(in_srgb,var(--danger)_65%,var(--zinc-50))]",
      )}
    >
      <Arrow size={14} aria-hidden />
      <span className="sr-only">{delta > 0 ? "Up" : "Down"}</span>
      {Math.abs(delta) < 0.1
        ? "<0.1"
        : Math.abs(delta).toLocaleString(undefined, {
            maximumFractionDigits: 1,
          })}
      %
    </span>
  );
}

const toggle =
  "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium text-zinc-400 hover:bg-zinc-900 aria-pressed:bg-zinc-900 aria-pressed:text-zinc-50";

export default function Overview({
  report,
  previous,
  detail,
  audience,
  moduleName,
  onModule,
  day,
  onDay,
  loading,
}: {
  report: Report;
  previous: Report;
  detail: Report;
  audience: Audience;
  moduleName: string;
  onModule: (name: string) => void;
  day: number | null;
  onDay: (date: number | null) => void;
  loading: boolean;
}) {
  const cli = audience === "cli";
  const measures =
    moduleName === "all"
      ? cli
        ? cliMeasures
        : webMeasures
      : cli
        ? cliModuleMeasures
        : moduleMeasures;
  const [selected, setMeasure] = useState<Measure>("events");
  const [mode, setMode] = useState<"previous" | "split" | "single">("previous");
  const [measure, label] =
    measures.find(([key]) => key === selected) ?? measures[0];
  const split = mode === "split" && audience === "all";
  const compare =
    mode === "previous" &&
    previous.summary.events > 0 &&
    previous.summary[measure] !== null;
  const showCli =
    report.commands.length > 0 &&
    (measure === "events" || measure === "modules" || measure === "actions");
  const { daily, summary, yesterdayCount } = report;
  const today = daily[daily.length - 1].all.events;
  const delta = today - yesterdayCount;
  const baseline =
    previous.daily[0].displayDate + " – " + previous.daily.at(-1)?.displayDate;
  const dayLabel = daily.find((d) => d.date === day)?.displayDate;
  const metric = summary[measure];
  const daysActive = daily.filter((d) => d.all.events > 0).length;
  const reference = {
    events:
      Math.round(summary.events / daily.length).toLocaleString() + " per day",
    visits: "Browser activity",
    actions: "Excludes visits",
    cliWrites:
      ((100 * summary.cliWrites) / summary.events).toFixed(1) + "% of calls",
    sessions: `${report.visits.length.toLocaleString()} ${report.visits.length === 1 ? "visit" : "visits"}`,
    duration: summary.duration === null ? "No samples" : "From browser exits",
    modules: daysActive + " active " + (daysActive === 1 ? "day" : "days"),
    failures:
      ((100 * summary.failures) / summary.events).toFixed(1) + "% of calls",
    latency: summary.latency === null ? "No samples" : "Server time",
  };

  return (
    <>
      <section
        role="group"
        aria-label="Chart metric"
        className="grid grid-cols-2 overflow-hidden rounded-xl border border-zinc-800 bg-[var(--surface)] @2xl:grid-cols-4"
      >
        {measures.map(([key, title, Icon]) => (
          <button
            type="button"
            key={key}
            aria-pressed={key === measure}
            title={
              title +
              " · " +
              baseline +
              " · " +
              formatMeasure(key, previous.summary[key])
            }
            onClick={() => setMeasure(key)}
            className={cn(
              "group relative min-w-0 border-zinc-800 px-3 py-3 text-left transition-colors odd:border-r last:border-r-0 focus-visible:-outline-offset-4! @max-2xl:nth-[-n+2]:border-b @2xl:border-r @3xl:px-5 @3xl:py-4",
              key === measure
                ? "bg-linear-to-t from-accent/10 to-transparent after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:bg-accent"
                : "hover:bg-zinc-900/60",
            )}
          >
            <span className="flex items-center gap-2 text-[13px] font-medium text-zinc-300">
              <Icon
                size={15}
                aria-hidden
                className={cn(
                  "hidden @xs:block",
                  key === measure && "text-accent",
                )}
              />
              {title}
            </span>{" "}
            <span className="mt-1 block text-2xl font-semibold tracking-tight @3xl:text-[30px] @3xl:leading-10">
              {formatMeasure(key, summary[key])}
            </span>
            <span className="mt-1 flex flex-wrap min-h-4 items-center gap-1 text-xs text-zinc-400">
              {previous.summary.events ? (
                <Change
                  current={summary[key]}
                  previous={previous.summary[key]}
                  measure={key}
                />
              ) : (
                reference[key]
              )}
              <span className="sr-only">
                Compared to {baseline} ·{" "}
                {formatMeasure(key, previous.summary[key])}
              </span>
              {previous.summary[key] !== null &&
                !!previous.summary[key] &&
                summary[key] !== null && (
                  <span className="hidden @xs:inline">
                    vs <span className="hidden @4xl:inline">prior </span>
                    {daily.length}d
                  </span>
                )}
            </span>
            <span
              className={cn(
                "absolute right-4 top-1/2 hidden w-[30%] -translate-y-1/2 @4xl:block",
                key === measure
                  ? "text-accent"
                  : "text-zinc-500 group-hover:text-accent",
                formatMeasure(key, summary[key]).length > 6 && "@4xl:hidden",
              )}
            >
              <Sparkline daily={daily} measure={key} />
            </span>
          </button>
        ))}
      </section>
      <div className="grid gap-4 @min-[850px]:grid-cols-[minmax(0,1.9fr)_minmax(19rem,1fr)]">
        <section
          aria-label="Activity overview"
          className="flex min-w-0 flex-col rounded-xl border border-zinc-800 bg-[var(--surface)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-4 pt-4 @2xl:px-5">
            <h2 className="text-base font-semibold tracking-tight">{label}</h2>
            <div className="flex flex-wrap items-center gap-1">
              {audience === "all" && (
                <button
                  type="button"
                  aria-label="Split by traffic"
                  aria-pressed={split}
                  onClick={() => setMode(split ? "single" : "split")}
                  className={toggle}
                >
                  <Split size={14} aria-hidden />
                  <span className="hidden @md:inline">Split by traffic</span>
                  <span className="@md:hidden">Split</span>
                </button>
              )}
              <label
                className={cn(
                  toggle,
                  "relative border border-zinc-800 focus-within:ring-2 focus-within:ring-accent",
                  day !== null && "border-accent text-zinc-100",
                )}
              >
                <CalendarDays size={14} aria-hidden />
                {dayLabel ?? "All days"}
                <ChevronDown size={13} aria-hidden />
                <select
                  aria-label="Inspect a day"
                  className="absolute inset-0 w-full cursor-pointer opacity-0"
                  value={day ?? ""}
                  onChange={(e) =>
                    onDay(e.target.value ? Number(e.target.value) : null)
                  }
                >
                  <option value="">All days</option>
                  {daily.map((d) => (
                    <option key={d.date} value={d.date}>
                      {d.displayDate}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
          <div className="mx-4 mb-2 flex min-h-10 flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-400 @2xl:mx-5">
            <span className="inline-flex items-center gap-2">
              <span className="h-0.5 w-4 bg-accent" />
              {split
                ? "Admin"
                : daily[0].displayDate + " – " + daily.at(-1)?.displayDate}
            </span>
            {split ? (
              <>
                <span className="inline-flex items-center gap-2">
                  <span className="w-4 border-t-2 border-dashed border-success" />
                  Public
                </span>
                {showCli && (
                  <span className="inline-flex items-center gap-2">
                    <span className="w-4 border-t-2 border-dotted border-warning" />
                    CLI
                  </span>
                )}
              </>
            ) : (
              previous.summary.events > 0 &&
              previous.summary[measure] !== null && (
                <button
                  type="button"
                  className="inline-flex min-h-9 items-center gap-2 hover:text-zinc-50 aria-[pressed=false]:line-through"
                  aria-label="Compare previous period"
                  aria-pressed={compare}
                  onClick={() => setMode(compare ? "single" : "previous")}
                >
                  <span className="w-4 border-t-2 border-dashed border-zinc-500" />
                  {baseline}
                </button>
              )
            )}
          </div>
          <div className="relative mx-2 min-h-52 flex-1 @2xl:min-h-60">
            <div className="absolute inset-0">
              {loading ? null : metric === null ? (
                <p className="grid h-full place-items-center px-4 text-center text-sm text-zinc-400">
                  {measure === "latency"
                    ? "No latency samples."
                    : "No session durations recorded."}
                </p>
              ) : (
                <TrendChart
                  daily={daily}
                  previous={compare ? previous.daily : undefined}
                  measure={measure}
                  split={split}
                  showCli={showCli}
                  label={label}
                  day={day}
                  onDay={onDay}
                />
              )}
            </div>
          </div>
          <div className="mt-4 flex min-h-12 flex-wrap items-center justify-between gap-2 border-t border-zinc-800 px-4 py-2 text-xs text-zinc-400 @2xl:px-5">
            {day !== null ? (
              <>
                <strong className="font-semibold text-zinc-100">
                  {dayLabel} · {detail.summary.events.toLocaleString()}{" "}
                  {cli ? "call" : "event"}
                  {detail.summary.events === 1 ? "" : "s"}
                </strong>
                <button
                  type="button"
                  onClick={() => onDay(null)}
                  className="flex min-h-8 items-center gap-1 font-medium text-zinc-100 hover:underline"
                >
                  <X size={14} />
                  Clear day
                </button>
              </>
            ) : (
              <>
                <p>
                  <strong className="font-semibold text-zinc-100">
                    {today.toLocaleString()} {cli ? "call" : "event"}
                    {today === 1 ? "" : "s"} today
                  </strong>
                  {" · "}
                  {delta === 0
                    ? "Same as"
                    : Math.abs(delta).toLocaleString() +
                      (delta > 0 ? " more than" : " fewer than")}{" "}
                  this time yesterday
                </p>
                <span className="hidden @4xl:inline">
                  Select a day to explore
                </span>
              </>
            )}
          </div>
        </section>
        <ModuleRanking
          key={audience + day}
          cli={cli}
          metrics={detail.allModules}
          selected={moduleName}
          onSelect={onModule}
          day={dayLabel}
        />
      </div>
    </>
  );
}
