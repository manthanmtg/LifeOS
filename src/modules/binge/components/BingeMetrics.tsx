"use client";

import { useId, useMemo } from "react";
import { motion } from "framer-motion";
import {
  Tv,
  Play,
  CheckCircle2,
  Star,
  Film,
  Clapperboard,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { BingeItem } from "../types";
import { buildBingeStats } from "./helpers";

function Sparkline({
  data,
  color,
  height = 28,
}: {
  data: number[];
  color: string;
  height?: number;
}) {
  // useId gives each instance a stable, unique ID so co-rendered sparklines
  // don't share the same SVG linearGradient id.
  const uid = useId();
  const gradientId = `spark-${uid.replace(/:/g, "")}`;

  if (data.length < 2) return null;
  const max = Math.max(...data, 1);
  const width = 76;
  const points = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * width;
      const y = height - (v / max) * (height - 4);
      return `${x},${y}`;
    })
    .join(" ");
  const areaPoints = `0,${height} ${points} ${width},${height}`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      className="overflow-visible shrink-0"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.32} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <polygon points={areaPoints} fill={`url(#${gradientId})`} />
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const cardVariants = {
  hidden: { opacity: 0, y: 10, scale: 0.98 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { delay: i * 0.05, duration: 0.3, ease: "easeOut" as const },
  }),
};

interface BingeMetricsProps {
  items: BingeItem[];
  monthAnchor: Date | null;
  activeTypeFilter?: string;
  onSelectTypeFilter?: (type: string) => void;
}

export default function BingeMetrics({
  items,
  monthAnchor,
  activeTypeFilter = "all",
  onSelectTypeFilter,
}: BingeMetricsProps) {
  const stats = useMemo(() => {
    return buildBingeStats(items, monthAnchor);
  }, [items, monthAnchor]);

  const metrics = [
    {
      label: "Library",
      value: stats.total,
      subtext:
        stats.toWatch > 0
          ? `${stats.toWatch} queued`
          : stats.dropped > 0
            ? `${stats.dropped} dropped`
            : "all tracked",
      icon: Tv,
      color: "text-zinc-50",
      badgeClass: "bg-accent/10 text-accent border-accent/20",
      sparkColor: "var(--color-accent)",
      sparkData: stats.monthlyData,
    },
    {
      label: "Watching",
      value: stats.watching,
      subtext: stats.watching > 0 ? "in progress" : "nothing active",
      icon: Play,
      color: "text-warning",
      badgeClass: "bg-warning/10 text-warning border-warning/20",
      pulse: stats.watching > 0,
    },
    {
      label: "Completed",
      value: stats.completed,
      subtext:
        stats.total > 0 ? `${stats.completionRate}% finished` : "0% finished",
      icon: CheckCircle2,
      color: "text-success",
      badgeClass: "bg-success/10 text-success border-success/20",
      sparkColor: "var(--color-success)",
      sparkData: stats.completionData,
    },
    {
      label: "Avg Score",
      value: stats.avgRating > 0 ? stats.avgRating.toFixed(1) : "—",
      subtext:
        stats.ratedCount > 0 ? `from ${stats.ratedCount} rated` : "not rated",
      icon: Star,
      color: "text-warning",
      badgeClass: "bg-warning/10 text-warning border-warning/20",
    },
  ];

  const typeBreakdown = [
    {
      type: "movie",
      label: "Movies",
      value: stats.movies,
      icon: Film,
      color: "text-accent",
      barClass: "bg-accent",
      activeClass: "border-accent/40 bg-accent/15 text-accent",
    },
    {
      type: "series",
      label: "Series",
      value: stats.series,
      icon: Tv,
      color: "text-success",
      barClass: "bg-success",
      activeClass: "border-success/40 bg-success/15 text-success",
    },
    {
      type: "anime",
      label: "Anime",
      value: stats.anime,
      icon: Sparkles,
      color: "text-danger",
      barClass: "bg-danger",
      activeClass: "border-danger/40 bg-danger/15 text-danger",
    },
    {
      type: "documentary",
      label: "Docs",
      value: stats.docs,
      icon: Clapperboard,
      color: "text-warning",
      barClass: "bg-warning",
      activeClass: "border-warning/40 bg-warning/15 text-warning",
    },
  ];

  return (
    <div className="space-y-3">
      {/* 4 Hero KPIs: 2x2 on mobile, 4-across on iPad & desktop */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3">
        {metrics.map((m, i) => (
          <motion.div
            key={m.label}
            custom={i}
            variants={cardVariants}
            initial="hidden"
            animate="visible"
            className="rounded-2xl border border-zinc-800/80 bg-zinc-950/55 p-3.5 sm:p-4 flex flex-col justify-between gap-2 min-w-0"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-400 truncate">
                {m.label}
              </span>
              <span
                className={cn(
                  "inline-flex items-center justify-center w-7 h-7 rounded-lg border shrink-0",
                  m.badgeClass,
                )}
              >
                <m.icon aria-hidden="true" className="w-3.5 h-3.5" />
              </span>
            </div>

            <div className="flex items-end justify-between gap-2 min-w-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "text-2xl sm:text-3xl font-bold tracking-tight tabular-nums leading-none",
                      m.color,
                    )}
                  >
                    {m.value}
                  </span>
                  {m.pulse && (
                    <span
                      aria-hidden="true"
                      className="w-2 h-2 rounded-full bg-warning animate-pulse shrink-0"
                    />
                  )}
                </div>
                <p className="text-xs text-zinc-500 mt-1.5 truncate tabular-nums">
                  {m.subtext}
                </p>
              </div>
              {m.sparkData && m.sparkColor && (
                <div className="hidden sm:block">
                  <Sparkline data={m.sparkData} color={m.sparkColor} />
                </div>
              )}
            </div>
          </motion.div>
        ))}
      </div>

      {/* Format Distribution Bar + Interactive Pills */}
      <div className="rounded-2xl border border-zinc-800/70 bg-zinc-950/45 p-3 sm:px-4 space-y-2.5">
        {stats.total > 0 && (
          <div
            aria-hidden="true"
            className="flex h-1.5 w-full overflow-hidden rounded-full bg-zinc-800/70 gap-0.5"
          >
            {typeBreakdown.map((t) => {
              if (t.value === 0) return null;
              const pct = (t.value / stats.total) * 100;
              return (
                <div
                  key={t.type}
                  style={{ width: `${pct}%` }}
                  className={cn(
                    "h-full rounded-full transition-all duration-500",
                    t.barClass,
                  )}
                />
              );
            })}
          </div>
        )}

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar sm:flex-wrap">
          {typeBreakdown.map((t) => {
            const isSelected = activeTypeFilter === t.type;
            const Tag = onSelectTypeFilter ? "button" : "div";
            return (
              <Tag
                key={t.type}
                {...(onSelectTypeFilter
                  ? {
                      type: "button" as const,
                      onClick: () =>
                        onSelectTypeFilter(isSelected ? "all" : t.type),
                      "aria-pressed": isSelected,
                    }
                  : {})}
                className={cn(
                  "inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 min-h-9 text-xs transition-colors shrink-0 touch-manipulation",
                  isSelected
                    ? t.activeClass
                    : "border-zinc-800/80 bg-zinc-900/60 text-zinc-300",
                  onSelectTypeFilter &&
                    !isSelected &&
                    "hover:border-zinc-700 hover:bg-zinc-900",
                )}
              >
                <t.icon
                  aria-hidden="true"
                  className={cn("w-3.5 h-3.5 shrink-0", t.color)}
                />
                <span className="font-medium">{t.label}</span>
                <span className="font-bold tabular-nums text-zinc-50">
                  {t.value}
                </span>
              </Tag>
            );
          })}
        </div>
      </div>
    </div>
  );
}
