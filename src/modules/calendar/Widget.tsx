"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CalendarDays, CheckCircle2, Clock } from "lucide-react";
import WidgetCard from "@/components/dashboard/WidgetCard";
import {
  WidgetHighlight,
  WidgetStat,
} from "@/components/dashboard/widget-primitives";
import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";
import type { CalendarEvent } from "@/lib/schemas";

type Summary = {
  count: number;
  first: Pick<CalendarEvent, "title" | "date" | "end_date" | "start"> | null;
};

export default function CalendarWidget() {
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<Summary>();
  useEffect(() => {
    const controller = new AbortController();
    fetchWidgetSummary("/api/widgets/summary?module_type=calendar_event", {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) return;
        const { data } = await response.json();
        if (!controller.signal.aborted) setSummary(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setSummary(undefined);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);
  const first = summary?.first;
  const label = (day: string) =>
    new Date(day).toLocaleDateString("en-GB", {
      timeZone: "UTC",
      day: "numeric",
      month: "short",
    });
  return (
    <WidgetCard
      title="Calendar"
      icon={CalendarDays}
      loading={loading}
      href="/admin/calendar"
    >
      <div className="space-y-3">
        <WidgetStat
          value={summary?.count ?? "—"}
          label={
            !summary
              ? "calendar summary unavailable"
              : summary.count === 1
                ? "event today"
                : "events today"
          }
        />
        {!summary ? (
          <WidgetHighlight
            icon={AlertTriangle}
            text="Unable to load calendar summary"
            subtext="Open Calendar to retry"
            variant="warning"
          />
        ) : first ? (
          <WidgetHighlight
            icon={Clock}
            text={first.title}
            subtext={
              label(first.date) +
              (first.date !== first.end_date
                ? " – " + label(first.end_date)
                : " · " + (first.start ?? "All day"))
            }
            variant="accent"
          />
        ) : (
          <WidgetHighlight
            icon={CheckCircle2}
            text="No upcoming events"
            subtext="Open Calendar to add an event"
            variant="success"
          />
        )}
      </div>
    </WidgetCard>
  );
}
