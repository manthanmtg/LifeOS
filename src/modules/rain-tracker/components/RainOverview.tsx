"use client";

import dynamic from "next/dynamic";
import { ChartNoAxesCombined, ChevronDown, CloudRain } from "lucide-react";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import type { RainAnalytics, RainChartType, RainDisplayUnit } from "../types";
import { RainLandscape } from "./RainLandscape";
import { disclosureClass } from "./styles";
import { rainAmountParts, formatRainDisplay } from "../utils";

const RainTrendChart = dynamic(
  () => import("./RainTrendChart").then((mod) => mod.RainTrendChart),
  {
    ssr: false,
    loading: () => (
      <div
        role="status"
        aria-label="Loading rainfall chart"
        className="flex min-w-0 flex-col justify-between gap-4 px-4 py-5 sm:px-6"
      >
        <div className="space-y-2">
          <SkeletonBlock className="h-6 w-40" />
          <SkeletonBlock className="h-4 w-32" />
        </div>
        <SkeletonBlock className="h-40 w-full rounded-lg @2xl/rain-overview:h-44" />
        <SkeletonBlock className="h-4 w-28" />
      </div>
    ),
  },
);

export function RainOverview({
  analytics,
  monthlyAggregate,
  latestAmount,
  last30Trend,
  displayUnit,
  chartType,
}: {
  analytics: RainAnalytics;
  latestAmount?: number;
  monthlyAggregate: Record<string, number>;
  last30Trend?: { value: number; label: string };
  displayUnit: RainDisplayUnit;
  chartType: RainChartType;
}) {
  const amount = (value: number) => formatRainDisplay(value, displayUnit);
  const recentStats = [
    { label: "Last 7 days", value: amount(analytics.last7) },
    { label: "Last 30 days", value: amount(analytics.last30) },
    { label: "All-time total", value: amount(analytics.total) },
  ];
  const latest = analytics.latestEntry;
  const statistics = [
    { label: "Largest reading", value: amount(analytics.maxSingle) },
    { label: "Average reading", value: amount(analytics.avgPerEntry) },
    { label: "Days with readings", value: analytics.rainyDays },
    analytics.wettestDay,
    analytics.wettestMonth,
    analytics.averageRainyDay,
    analytics.drySpell && {
      ...analytics.drySpell,
      label: "Time since last reading",
      value:
        analytics.drySpell.label === "Updated today"
          ? "Less than a day"
          : analytics.drySpell.value,
    },
  ];

  return (
    <section
      aria-label="Rainfall overview"
      className="@container/rain-overview overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950"
    >
      <div className="grid @2xl/rain-overview:grid-cols-[minmax(21rem,2fr)_minmax(0,3fr)]">
        <div className="flex min-w-0 flex-col border-b border-zinc-800 @2xl/rain-overview:border-r @2xl/rain-overview:border-b-0">
          <div className="relative isolate flex-1 px-5 pt-5 pb-20 sm:px-6 sm:pt-6">
            <div className="absolute inset-0 -z-10">
              <RainLandscape />
            </div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
              <CloudRain aria-hidden="true" className="size-5 text-accent" />
              Latest reading
            </h2>
            {latest && latestAmount !== undefined ? (
              <>
                <p className="mt-2 flex flex-wrap items-baseline gap-x-3 text-5xl font-semibold tracking-tight text-zinc-50 tabular-nums @5xl/rain-overview:text-6xl">
                  {rainAmountParts(latestAmount, displayUnit).map((part) => (
                    <span key={part.unit} className="min-w-0 break-words">
                      {part.value}
                      <span className="ml-1.5 text-lg font-medium tracking-normal text-zinc-300">
                        {" "}
                        {part.unit}
                      </span>
                    </span>
                  ))}
                </p>
                <p className="mt-1.5 text-sm font-medium text-zinc-300">
                  {latest.sublabel}
                </p>
              </>
            ) : (
              <p className="mt-4 text-xl font-semibold text-zinc-100">
                No readings yet
              </p>
            )}
          </div>
          <dl className="grid grid-cols-3 divide-x divide-zinc-800 py-4">
            {recentStats.map(({ label, value }) => (
              <div key={label} className="px-2 text-center">
                <dt className="text-xs text-zinc-400">{label}</dt>
                <dd className="mt-1 text-sm font-semibold text-zinc-100 tabular-nums break-words @5xl/rain-overview:text-base">
                  {latest ? value : "—"}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <RainTrendChart
          monthlyAggregate={monthlyAggregate}
          chartType={chartType}
          displayUnit={displayUnit}
        />
      </div>

      <details className="group border-t border-zinc-800 px-5 sm:px-6">
        <summary className={disclosureClass}>
          <span className="flex items-center gap-2">
            <ChartNoAxesCombined
              aria-hidden="true"
              className="size-4 text-zinc-400"
            />
            Rainfall statistics
          </span>
          <ChevronDown
            aria-hidden="true"
            className="size-4 text-zinc-500 group-open:rotate-180"
          />
        </summary>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-5 border-t border-zinc-800 py-5 @xl/rain-overview:grid-cols-3 @4xl/rain-overview:grid-cols-4">
          {last30Trend && (
            <div>
              <dt className="text-xs text-zinc-500">Change over 30 days</dt>
              <dd className="mt-1 text-sm font-semibold tabular-nums text-zinc-100">
                {last30Trend.value > 0 ? "+" : ""}
                {last30Trend.value.toFixed(1)}%
              </dd>
              <dd className="mt-0.5 text-xs text-zinc-500">
                vs. previous 30 days
              </dd>
            </div>
          )}
          {statistics.map((item) =>
            item ? (
              <div key={item.label}>
                <dt className="text-xs text-zinc-500">{item.label}</dt>
                <dd className="mt-1 text-sm font-semibold tabular-nums text-zinc-100">
                  {item.value}
                </dd>
                {"sublabel" in item && item.sublabel && (
                  <dd className="mt-0.5 text-xs text-zinc-500">
                    {item.sublabel}
                  </dd>
                )}
              </div>
            ) : null,
          )}
        </dl>
      </details>
    </section>
  );
}
