"use client";

import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import dynamic from "next/dynamic";
import {
  ChevronDown,
  Layers,
  RefreshCw,
  SlidersHorizontal,
  Split,
  X,
} from "lucide-react";
import { AdminModuleSkeleton } from "@/components/ui/Skeletons";
import { cn } from "@/lib/utils";
import {
  buildReport,
  formatMeasure,
  rank,
  readableName,
  type Audience,
  type Measure,
  type MetricEvent,
  type Report,
} from "./analytics";
import { Breakdowns, ModuleRanking } from "./Breakdowns";

export { getDeviceData, getAverageSessionFormatted } from "./analytics";

const TrendChart = dynamic(() => import("./TrendChart"), {
  ssr: false,
  loading: () => (
    <div
      role="status"
      aria-label="Loading engagement chart"
      className="h-full w-full animate-pulse rounded-xl bg-zinc-900/50"
    />
  ),
});

const webMeasures = [
  ["events", "Total events"],
  ["sessions", "Unique sessions"],
  ["duration", "Avg. session"],
  ["modules", "Active modules"],
] as const;

const cliMeasures = [
  ["events", "CLI calls"],
  ["failures", "Failed calls"],
  ["latency", "Avg. latency"],
  ["modules", "Active modules"],
] as const;

function Overview({
  report,
  audience,
  updated,
  loading,
}: {
  report: Report;
  audience: Audience;
  updated: Date;
  loading: boolean;
}) {
  const measures = audience === "cli" ? cliMeasures : webMeasures;
  const [selected, setMeasure] = useState<Measure>("events");
  const measure = measures.some(([key]) => key === selected)
    ? selected
    : "events";
  const showCli =
    report.commands.length > 0 &&
    (measure === "events" || measure === "modules");
  const [compare, setCompare] = useState(false);
  const split = compare && audience === "all";
  const { daily, summary, yesterdayCount } = report;
  const today = daily[daily.length - 1].all.events;
  const delta = today - yesterdayCount;
  const label = measures.find(([key]) => key === measure)![1];
  return (
    <section
      aria-label="Activity overview"
      className="flex min-w-0 flex-col rounded-xl border border-zinc-800 bg-[var(--surface)]"
    >
      <div
        role="group"
        aria-label="Chart metric"
        className="grid grid-cols-2 @2xl:grid-cols-4 overflow-hidden rounded-t-xl border-b border-zinc-800"
      >
        {measures.map(([key, title]) => (
          <button
            key={key}
            type="button"
            aria-pressed={measure === key}
            onClick={() => setMeasure(key)}
            className={cn(
              "relative px-4 py-3 text-left transition-colors focus-visible:-outline-offset-4! @2xl:py-4 @4xl:px-5",
              "odd:border-r border-zinc-800 @2xl:border-r last:border-r-0 @max-2xl:nth-[-n+2]:border-b",
              measure === key
                ? "bg-accent/[0.06] after:absolute after:inset-x-0 after:top-0 after:h-[3px] after:bg-accent"
                : "hover:bg-zinc-900",
            )}
          >
            <span className="block text-xs font-medium text-zinc-400">
              {title}
            </span>{" "}
            <span className="mt-1 block text-xl font-semibold tracking-tight @4xl:text-2xl">
              {formatMeasure(key, summary[key])}
            </span>
          </button>
        ))}
      </div>
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-1 px-4 py-2 text-xs @2xl:px-5">
        <h2 className="flex items-center gap-2 font-medium text-zinc-300">
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 bg-accent" />
            {split ? "Admin" : label}{" "}
          </span>
          {split && (
            <span className="flex items-center gap-1.5">
              <span className="w-4 border-t-2 border-dashed border-success" />
              Public
            </span>
          )}
          {split && showCli && (
            <span className="flex items-center gap-1.5">
              <span className="w-4 border-t-2 border-dotted border-warning" />
              CLI
            </span>
          )}
        </h2>
        {audience === "all" && (
          <button
            type="button"
            aria-pressed={split}
            onClick={() => setCompare(!compare)}
            className="flex min-h-9 items-center gap-1.5 rounded-md px-2 font-medium text-zinc-400 hover:bg-zinc-900 aria-pressed:bg-accent/10 aria-pressed:text-zinc-100"
          >
            <Split size={14} aria-hidden />
            Split by traffic
          </button>
        )}
      </div>
      <div className="relative mx-2 min-h-52 flex-1 @2xl:min-h-60">
        <div className="absolute inset-0">
          {loading ? null : summary[measure] === null ? (
            <p className="grid h-full place-items-center text-sm text-zinc-400">
              No session durations recorded.
            </p>
          ) : (
            <TrendChart
              daily={daily}
              measure={measure}
              split={split}
              showCli={showCli}
              label={label}
            />
          )}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2 border-t border-zinc-800 px-4 py-3 text-xs text-zinc-400 @2xl:px-5">
        <p>
          <strong className="font-semibold text-zinc-100">
            {today.toLocaleString()}{" "}
            {audience === "cli"
              ? today === 1
                ? "call"
                : "calls"
              : today === 1
                ? "event"
                : "events"}{" "}
            today
          </strong>{" "}
          <span className="block @3xl:inline @3xl:ml-1">
            {delta === 0
              ? "Same as"
              : `${Math.abs(delta).toLocaleString()} ${delta > 0 ? "more" : "fewer"} than`}{" "}
            this time yesterday
          </span>
        </p>
        <span>
          Updated{" "}
          {updated.toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </span>
      </div>
    </section>
  );
}

const audiences = [
  ["all", "All traffic"],
  ["admin", "Admin"],
  ["public", "Public"],
  ["cli", "CLI"],
] as const;
const control =
  "flex min-h-10 items-center rounded-lg border border-zinc-800 bg-[var(--surface)] text-[13px] font-medium @3xl:min-h-9";
const choice =
  "min-h-9 rounded-md px-2 text-zinc-400 hover:text-zinc-50 aria-pressed:bg-zinc-800/70 aria-pressed:text-zinc-50 @3xl:min-h-7";

export default function AnalyticsAdminView() {
  const [metrics, setMetrics] = useState<MetricEvent[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);
  const header = useRef<HTMLElement>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [dateRange, setDateRange] = useState("30");
  const [selectedModule, setSelectedModule] = useState<string>("all");
  const [audience, setAudience] = useState<Audience>("all");
  const [loadedRange, setLoadedRange] = useState(dateRange);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const fetchMetrics = useCallback(async () => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const r = await fetch(`/api/metrics?days=${dateRange}`);
      const d = await r.json();
      if (currentRequest !== requestId.current) return;
      if (!r.ok) throw new Error(d.error || "Failed to fetch metrics");
      setMetrics(d.data || []);
      setNowMs(Date.now());
      setLoadedRange(dateRange);
    } catch (err: unknown) {
      if (currentRequest !== requestId.current) return;
      const message =
        err instanceof Error
          ? err.message
          : "An unknown error occurred while loading analytics.";
      console.error("fetchMetrics failed:", err);
      setError(message);
      setMetrics([]);
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, [dateRange]);

  useEffect(() => {
    const activeRequestId = requestId;
    fetchMetrics();
    return () => {
      activeRequestId.current++;
    };
  }, [fetchMetrics]);
  const availableModules = useMemo(() => {
    const names = rank(metrics ?? [], (m) => m.module).map((m) => m.name);
    if (selectedModule !== "all" && !names.includes(selectedModule))
      names.push(selectedModule);
    return names;
  }, [metrics, selectedModule]);
  const report = useMemo(
    () =>
      buildReport(
        metrics ?? [],
        nowMs,
        Number(loadedRange),
        audience,
        selectedModule,
      ),
    [metrics, nowMs, loadedRange, audience, selectedModule],
  );
  const filtered = selectedModule !== "all" || audience !== "all";
  const clearFilters = () => {
    setAudience("all");
    setSelectedModule("all");
  };
  const moduleLabel =
    selectedModule === "all" ? "All modules" : readableName(selectedModule);

  if (loading && metrics === null)
    return (
      <div role="status" aria-label="Loading analytics">
        <AdminModuleSkeleton />
      </div>
    );

  return (
    <div className="@container space-y-4 pb-10 tabular-nums">
      <header
        ref={header}
        className="scroll-mt-16 lg:scroll-mt-4 flex flex-wrap items-center justify-between gap-3"
      >
        <div>
          <h1 className="text-2xl font-semibold @3xl:text-[28px]">
            OS Analytics
          </h1>
          <p className="mt-0.5 text-xs text-zinc-400">
            {report.daily[0].displayDate} – {report.daily.at(-1)?.displayDate}
          </p>
        </div>
        <button
          type="button"
          aria-controls="analytics-filters"
          aria-expanded={filtersOpen}
          onClick={() => setFiltersOpen(!filtersOpen)}
          className={cn(control, "max-w-full gap-2 px-3 @3xl:hidden")}
        >
          <SlidersHorizontal size={15} aria-hidden />
          Filters{" "}
          <span className="sr-only">
            {filtered
              ? `${moduleLabel} · ${audience === "all" ? "All traffic" : audience}`
              : ""}
          </span>
        </button>
        <div className="flex w-full flex-wrap items-center justify-between gap-2 @3xl:w-auto">
          <div
            id="analytics-filters"
            className={cn(
              "w-full gap-2 @3xl:contents",
              filtersOpen ? "grid" : "hidden",
            )}
          >
            <div
              className={cn(
                control,
                "relative min-w-0 @3xl:w-40",
                selectedModule !== "all" && "border-accent",
              )}
            >
              <Layers
                aria-hidden
                size={15}
                className="pointer-events-none absolute left-3 text-zinc-400"
              />
              <select
                aria-label="Filter by module"
                value={selectedModule}
                onChange={(e) => setSelectedModule(e.target.value)}
                className="min-h-[inherit] w-full appearance-none truncate rounded-lg bg-transparent pl-9 pr-8"
              >
                <option value="all">All modules</option>
                {availableModules.map((m) => (
                  <option key={m} value={m}>
                    {readableName(m)}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden
                size={15}
                className="pointer-events-none absolute right-2 text-zinc-400"
              />
            </div>
            <div
              role="group"
              aria-label="Traffic source filter"
              className={cn(control, "p-0.5")}
            >
              {audiences.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={audience === id}
                  aria-label={id === "all" ? label : `${label} Only`}
                  onClick={() => setAudience(id)}
                  className={cn(choice, "flex-1 whitespace-nowrap")}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div
            role="group"
            aria-label="Date range filter"
            className={cn(control, "p-0.5")}
          >
            {["7", "30", "90"].map((range) => (
              <button
                key={range}
                type="button"
                aria-pressed={dateRange === range}
                aria-label={`${range} days`}
                onClick={() => setDateRange(range)}
                className={cn(choice, "min-w-14 @3xl:min-w-11 @3xl:px-2")}
              >
                {range}d
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-label="Refresh analytics metrics"
            title="Refresh"
            disabled={loading}
            onClick={fetchMetrics}
            className={cn(
              control,
              "justify-center px-3 text-zinc-300 hover:bg-zinc-900 @3xl:px-2.5",
            )}
          >
            <RefreshCw
              size={15}
              aria-hidden
              className={cn(loading && "motion-safe:animate-spin")}
            />
          </button>
        </div>
      </header>
      {filtered && (
        <button
          type="button"
          className="flex min-h-8 max-w-full items-center gap-2 text-sm text-zinc-300 hover:text-zinc-50"
          onClick={clearFilters}
        >
          <X size={15} aria-hidden />
          <span className="truncate">
            Clear filters · {moduleLabel}
            {audience !== "all" &&
              ` · ${audience === "cli" ? "CLI" : readableName(audience)} only`}
          </span>
        </button>
      )}
      {metrics?.length === 10000 && (
        <p className="text-sm text-zinc-400">
          Limited to the latest 10,000 events. Earlier days may be incomplete.
        </p>
      )}
      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-danger/40 p-6 text-sm"
        >
          {error}{" "}
          <button
            type="button"
            className="ml-2 underline"
            onClick={fetchMetrics}
          >
            Retry
          </button>
        </div>
      ) : (
        <>
          {loading && (
            <div role="status" aria-label="Loading analytics">
              <AdminModuleSkeleton />
            </div>
          )}
          <div hidden={loading} className="space-y-4">
            <div className="grid gap-4 @min-[850px]:grid-cols-[minmax(0,1.9fr)_minmax(19rem,1fr)]">
              {report.events.length > 0 ? (
                <Overview
                  report={report}
                  audience={audience}
                  updated={new Date(nowMs)}
                  loading={loading}
                />
              ) : (
                <section className="flex min-h-56 flex-col items-center justify-center rounded-xl border border-zinc-800 bg-[var(--surface)] p-6 text-center">
                  <h2 className="font-semibold">
                    {filtered
                      ? "No matching events"
                      : "No activity in this period"}
                  </h2>
                  <p className="mt-1 text-sm text-zinc-400">
                    {filtered
                      ? "Clear the filters or choose another date range."
                      : "Recorded events will appear here."}
                  </p>
                  {filtered && (
                    <button
                      type="button"
                      className="mt-3 text-sm underline"
                      onClick={clearFilters}
                    >
                      Show all traffic
                    </button>
                  )}
                </section>
              )}
              <ModuleRanking
                key={audience}
                cli={audience === "cli"}
                metrics={report.allModules}
                selected={selectedModule}
                onSelect={(name) => {
                  setSelectedModule(name);
                  if (
                    header.current &&
                    header.current.getBoundingClientRect().top < 0
                  ) {
                    header.current.scrollIntoView({ block: "start" });
                  }
                }}
              />
            </div>
            {report.events.length > 0 && (
              <Breakdowns
                report={report}
                cli={audience === "cli"}
                onCli={() => setAudience("cli")}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}
