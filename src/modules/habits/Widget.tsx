"use client";

import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Target, Flame, TrendingUp } from "lucide-react";
import WidgetCard from "@/components/dashboard/WidgetCard";
import {
  WidgetStat,
  WidgetHighlight,
} from "@/components/dashboard/widget-primitives";
import type { HabitMetricsData } from "./components/types";

const EMPTY_SUMMARY: HabitMetricsData = {
  totalHabits: 0,
  completedToday: 0,
  bestCurrentStreak: 0,
  weeklyCompletionRate: 0,
  weeklyTrend: 0,
  last7Days: [0, 0, 0, 0, 0, 0, 0],
};

export default function HabitsWidget() {
  const [summary, setSummary] = useState<HabitMetricsData>(EMPTY_SUMMARY);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    fetchWidgetSummary("/api/widgets/summary?module_type=habit", {
      signal: controller.signal,
    })
      .then((r) => {
        if (r.ok === false) throw Error();
        return r.json();
      })
      .then((d) => setSummary(d.data || EMPTY_SUMMARY))
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, []);

  if (failed)
    return (
      <WidgetCard title="Habits" icon={Target} href="/admin/habits">
        <p>Habit summary unavailable</p>
      </WidgetCard>
    );
  const streakText =
    summary.bestCurrentStreak > 0
      ? `${summary.bestCurrentStreak}d current streak`
      : "No active streak yet";
  const trendLabel =
    summary.weeklyTrend > 0
      ? `${summary.weeklyTrend}% above last week`
      : summary.weeklyTrend < 0
        ? `${Math.abs(summary.weeklyTrend)}% below last week`
        : "Even with last week";
  const highlightVariant =
    summary.totalHabits === 0
      ? "warning"
      : summary.weeklyCompletionRate >= 70
        ? "success"
        : summary.weeklyTrend < 0
          ? "warning"
          : "accent";
  const emptyState = summary.totalHabits === 0;
  const heroValue = emptyState
    ? "No habits"
    : `${summary.completedToday}/${summary.totalHabits}`;
  const heroLabel = emptyState ? "to track" : "completed today";
  const highlightText = emptyState
    ? "No habits configured yet"
    : `${summary.weeklyCompletionRate}% weekly completion`;
  const highlightSubtext = emptyState
    ? "Add your first habit to start building streaks"
    : `${streakText} · ${trendLabel}`;

  return (
    <WidgetCard
      title="Habits"
      icon={Target}
      loading={loading}
      href="/admin/habits"
    >
      <motion.div
        className="space-y-3"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: "easeOut" }}
      >
        {!!summary.totalHabits && (
          <div
            className="flex gap-1.5"
            role="img"
            aria-label={
              "Last seven days · " + (summary.last7Days || []).join(", ")
            }
          >
            {summary.last7Days?.map((n, i) => (
              <span
                key={i}
                className="h-3 flex-1 bg-accent rounded-sm"
                style={{
                  opacity:
                    0.15 + (0.85 * n) / Math.max(1, ...summary.last7Days),
                }}
              />
            ))}
          </div>
        )}
        <WidgetStat value={heroValue} label={heroLabel} />
        <WidgetHighlight
          icon={summary.bestCurrentStreak > 0 ? Flame : TrendingUp}
          text={highlightText}
          subtext={highlightSubtext}
          variant={highlightVariant}
        />
      </motion.div>
    </WidgetCard>
  );
}
