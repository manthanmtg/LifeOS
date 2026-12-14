"use client";

import { Clapperboard, Film, Sparkles, Tv } from "lucide-react";
import { cn } from "@/lib/utils";
import type { BingeItem } from "../types";
import { buildBingeStats } from "./helpers";

interface BingeMetricsProps {
  items: BingeItem[];
  monthAnchor: Date | null;
  activeTypeFilter: string;
  onSelectTypeFilter: (type: string) => void;
}

export default function BingeMetrics({
  items,
  monthAnchor,
  activeTypeFilter,
  onSelectTypeFilter,
}: BingeMetricsProps) {
  const stats = buildBingeStats(items, monthAnchor);
  const breakdown = [
    { type: "movie", label: "Movies", icon: Film, value: stats.movies },
    { type: "series", label: "Series", icon: Tv, value: stats.series },
    { type: "anime", label: "Anime", icon: Sparkles, value: stats.anime },
    {
      type: "documentary",
      label: "Documentaries",
      icon: Clapperboard,
      value: stats.docs,
    },
  ];
  const peak = Math.max(1, ...stats.monthlyData);
  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-2 gap-4">
        {[
          ["Library", stats.total, `${stats.toWatch} queued`],
          ["Watching", stats.watching, `${stats.dropped} dropped`],
          ["Completed", stats.completed, `${stats.completionRate}% finished`],
          [
            "Avg score",
            stats.ratedCount ? stats.avgRating.toFixed(1) : "—",
            `${stats.ratedCount} rated`,
          ],
        ].map(([label, value, note]) => (
          <div key={label}>
            <dt className="text-sm font-medium text-zinc-300">{label}</dt>
            <dd className="flex flex-wrap items-baseline gap-x-2 text-xl font-semibold tabular-nums">
              {value}
              <span className="text-xs font-normal text-zinc-400">{note}</span>
            </dd>
          </div>
        ))}
      </dl>
      {monthAnchor && stats.monthlyData.some(Boolean) && (
        <div className="border-t border-zinc-800 pt-4">
          <h3 className="mb-3 text-sm font-semibold">Titles added</h3>
          <div className="flex items-end justify-between gap-2">
            {stats.monthlyData.map((count, index) => {
              const month = new Date(
                Date.UTC(
                  monthAnchor.getUTCFullYear(),
                  monthAnchor.getUTCMonth() - 5 + index,
                  1,
                ),
              );
              return (
                <div
                  key={month.toISOString()}
                  className="flex flex-1 flex-col items-center gap-1 text-xs tabular-nums text-zinc-400"
                >
                  <span className="font-medium text-zinc-100">{count}</span>
                  <div
                    className="w-3/5 rounded-t bg-accent/80"
                    style={{ height: Math.max(1, (44 * count) / peak) }}
                  />
                  {month.toLocaleDateString("en", {
                    month: "short",
                    timeZone: "UTC",
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}
      <div className="border-t border-zinc-800 pt-3">
        <h3 className="mb-1 text-sm font-semibold">Browse by type</h3>
        {breakdown.map(({ type, label, icon: Icon, value }) => (
          <button
            key={type}
            type="button"
            aria-pressed={activeTypeFilter === type}
            onClick={() =>
              onSelectTypeFilter(activeTypeFilter === type ? "all" : type)
            }
            className={cn(
              "flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-sm hover:bg-zinc-800",
              activeTypeFilter === type && "bg-accent/10",
            )}
          >
            <Icon className="size-4 text-zinc-400" />
            {label}
            <span className="ml-auto h-1.5 w-1/4 overflow-hidden rounded-full bg-zinc-800">
              <span
                className="block h-full rounded-full bg-accent"
                style={{ width: `${(value * 100) / (stats.total || 1)}%` }}
              />
            </span>
            <span className="w-8 text-right font-semibold tabular-nums">
              {value}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
