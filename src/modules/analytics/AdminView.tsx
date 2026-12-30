"use client";

import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import Overview from "./Overview";
import { loadMetrics } from "./loadMetrics";
import {
  ChevronDown,
  Layers,
  RefreshCw,
  SlidersHorizontal,
  Download,
  X,
} from "lucide-react";
import { AdminModuleSkeleton } from "@/components/ui/Skeletons";
import { cn } from "@/lib/utils";
import {
  buildReport,
  comparisonTime,
  dailyCsv,
  rank,
  readableName,
  type Audience,
  type MetricEvent,
} from "./analytics";
import { Breakdowns } from "./Breakdowns";

export { getDeviceData, getAverageSessionFormatted } from "./analytics";

const audiences = [
  ["all", "All traffic"],
  ["admin", "Admin"],
  ["public", "Public"],
  ["cli", "CLI"],
] as const;
const control =
  "flex min-h-11 items-center rounded-lg border border-zinc-800 bg-[var(--surface)] text-[13px] font-medium @3xl:min-h-9";
const choice =
  "min-h-11 rounded-md px-2 text-zinc-400 hover:text-zinc-50 aria-pressed:bg-zinc-800/70 aria-pressed:text-zinc-50 @3xl:min-h-7";

export default function AnalyticsAdminView() {
  const [metrics, setMetrics] = useState<MetricEvent[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const [day, setDay] = useState<number | null>(null);
  const header = useRef<HTMLElement>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [dateRange, setDateRange] = useState("30");
  const [selectedModule, setSelectedModule] = useState<string>("all");
  const [audience, setAudience] = useState<Audience>("all");
  const [loadedRange, setLoadedRange] = useState(dateRange);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const fetchMetrics = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const now = new Date();
    setLoading(true);
    setError(null);
    try {
      const data = await loadMetrics(Number(dateRange), now, controller.signal);
      if (controller.signal.aborted) return;
      setMetrics(data);
      setNowMs(now.getTime());
      setLoadedRange(dateRange);
      setDay(null);
    } catch (err: unknown) {
      if (controller.signal.aborted) return;
      setError(
        err instanceof Error ? err.message : "Could not load analytics.",
      );
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [dateRange]);
  useEffect(() => {
    fetchMetrics();
    return () => request.current?.abort();
  }, [fetchMetrics]);
  const availableModules = useMemo(() => {
    const start = new Date(nowMs);
    start.setDate(start.getDate() - Number(loadedRange) + 1);
    start.setHours(0, 0, 0, 0);
    const names = rank(
      (metrics ?? []).filter((m) => Date.parse(m.timestamp) >= start.getTime()),
      (m) => m.module,
    ).map((m) => m.name);
    if (selectedModule !== "all" && !names.includes(selectedModule))
      names.push(selectedModule);
    return names;
  }, [metrics, selectedModule, loadedRange, nowMs]);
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
  const previous = useMemo(
    () =>
      buildReport(
        metrics ?? [],
        comparisonTime(nowMs, Number(loadedRange)),
        Number(loadedRange),
        audience,
        selectedModule,
      ),
    [metrics, nowMs, loadedRange, audience, selectedModule],
  );
  const detail = useMemo(() => {
    if (day === null) return report;
    const end = new Date(day);
    end.setHours(23, 59, 59, 999);
    return buildReport(
      report.allModules,
      Math.min(nowMs, end.getTime()),
      1,
      audience,
      selectedModule,
    );
  }, [day, report, nowMs, audience, selectedModule]);
  const selectAudience = (value: Audience) => {
    setAudience(value);
    setDay(null);
  };
  const filtered = selectedModule !== "all" || audience !== "all";
  const clearFilters = () => {
    selectAudience("all");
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
            {report.daily[0].displayDate} – {report.daily.at(-1)?.displayDate} ·
            Updated{" "}
            {new Date(nowMs).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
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
                onChange={(e) => {
                  setSelectedModule(e.target.value);
                  setDay(null);
                }}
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
                  onClick={() => selectAudience(id)}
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
          <div className="flex items-center gap-2">
            <button
              type="button"
              title="Export daily totals as CSV"
              aria-label="Export daily totals as CSV"
              disabled={loading || !!error || !report.events.length}
              className={cn(
                control,
                "min-w-11 justify-center px-3 text-zinc-300 hover:bg-zinc-900 disabled:opacity-40 @3xl:min-w-0 @3xl:px-2.5",
              )}
              onClick={() => {
                const url = URL.createObjectURL(
                  new Blob([dailyCsv(report.daily)], {
                    type: "text/csv;charset=utf-8",
                  }),
                );
                const a = document.createElement("a");
                a.href = url;
                a.download =
                  "analytics-" +
                  audience +
                  "-" +
                  selectedModule +
                  "-" +
                  loadedRange +
                  "d.csv";
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
              }}
            >
              <Download size={15} aria-hidden />
            </button>
            <button
              type="button"
              aria-label="Refresh analytics metrics"
              title="Refresh"
              disabled={loading}
              onClick={fetchMetrics}
              className={cn(
                control,
                "min-w-11 justify-center px-3 text-zinc-300 hover:bg-zinc-900 disabled:opacity-40 @3xl:min-w-0 @3xl:px-2.5",
              )}
            >
              <RefreshCw
                size={15}
                aria-hidden
                className={cn(loading && "motion-safe:animate-spin")}
              />
            </button>
          </div>
        </div>
      </header>
      {filtered && (
        <button
          type="button"
          className="flex min-h-11 max-w-full items-center @3xl:min-h-8 gap-2 text-sm text-zinc-300 hover:text-zinc-50"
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
      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-danger/40 p-6 text-sm"
        >
          {error}{" "}
          <button
            type="button"
            className="ml-2 min-h-11 underline @3xl:min-h-0"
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
            {report.events.length > 0 ? (
              <>
                <Overview
                  report={report}
                  previous={previous}
                  detail={detail}
                  audience={audience}
                  day={day}
                  onDay={setDay}
                  moduleName={selectedModule}
                  loading={loading}
                  onModule={(name) => {
                    setSelectedModule(name);
                    if (
                      header.current &&
                      header.current.getBoundingClientRect().top < 0
                    )
                      header.current.scrollIntoView({ block: "start" });
                  }}
                />
                {detail.events.length ? (
                  <Breakdowns
                    key={[audience, selectedModule, day, nowMs].join("/")}
                    report={detail}
                    cli={audience === "cli"}
                    onCli={() => {
                      setAudience("cli");
                      header.current?.scrollIntoView({ block: "start" });
                    }}
                  />
                ) : (
                  <p className="rounded-xl border border-zinc-800 p-6 text-center text-sm text-zinc-400">
                    No matching events on {detail.daily[0].displayDate}.
                  </p>
                )}
              </>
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
                    className="mt-3 min-h-11 text-sm underline @3xl:min-h-0"
                    onClick={clearFilters}
                  >
                    Show all traffic
                  </button>
                )}
              </section>
            )}
          </div>
        </>
      )}
    </div>
  );
}
