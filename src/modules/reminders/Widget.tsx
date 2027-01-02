"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, BellRing, CheckCircle2, Clock } from "lucide-react";
import WidgetCard from "@/components/dashboard/WidgetCard";
import {
  WidgetHighlight,
  WidgetStat,
} from "@/components/dashboard/widget-primitives";
import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";
import type { Reminder } from "@/lib/schemas";

type Summary = {
  count: number;
  first: Pick<Reminder, "title" | "due_at"> | null;
};

export default function RemindersWidget() {
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [overdue, setOverdue] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetchWidgetSummary("/api/widgets/summary?module_type=reminder", {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) return;
        const { data } = await response.json();
        if (!controller.signal.aborted) {
          setSummary(data ?? null);
          setOverdue(
            !!data?.first &&
              new Date(data.first.due_at).getTime() <= Date.now(),
          );
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setSummary(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);
  const first = summary?.first;
  return (
    <WidgetCard
      title="Reminders"
      icon={BellRing}
      loading={loading}
      href="/admin/reminders"
    >
      <div className="space-y-3">
        <WidgetStat
          value={summary?.count ?? "—"}
          label={
            !summary
              ? "reminders summary unavailable"
              : summary.count
                ? "pending"
                : "all clear"
          }
        />
        {!summary ? (
          <WidgetHighlight
            icon={AlertTriangle}
            text="Unable to load reminders summary"
            subtext="Open Reminders to retry"
            variant="warning"
          />
        ) : first ? (
          <WidgetHighlight
            icon={Clock}
            text={first.title}
            subtext={`${overdue ? "Overdue · " : ""}${new Date(
              first.due_at,
            ).toLocaleString(undefined, {
              dateStyle: "medium",
              timeStyle: "short",
            })}`}
            variant={overdue ? "warning" : "accent"}
          />
        ) : (
          <WidgetHighlight
            icon={CheckCircle2}
            text="No upcoming reminders"
            subtext="Add a reminder to stay on track"
            variant="success"
          />
        )}
      </div>
    </WidgetCard>
  );
}
