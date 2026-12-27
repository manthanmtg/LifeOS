"use client";
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  BookHeart,
  CalendarDays,
  CheckCircle2,
} from "lucide-react";
import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";
import WidgetCard from "@/components/dashboard/WidgetCard";
import {
  WidgetStat,
  WidgetHighlight,
} from "@/components/dashboard/widget-primitives";

export default function JournalWidget() {
  const [summary, setSummary] = useState<{ total: number; today: number }>();
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    fetchWidgetSummary("/api/widgets/summary?module_type=journal_entry", {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) return;
        const { data } = await res.json();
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
  return (
    <WidgetCard
      title="Journal"
      icon={BookHeart}
      href="/admin/journal"
      loading={loading}
    >
      <div className="space-y-3">
        <WidgetStat
          value={summary?.total ?? "—"}
          label={
            !summary
              ? "journal summary unavailable"
              : summary.total === 1
                ? "entry"
                : "entries"
          }
        />
        {!summary ? (
          <WidgetHighlight
            icon={AlertTriangle}
            text="Unable to load journal summary"
            subtext="Open Journal to retry"
            variant="warning"
          />
        ) : summary.today > 0 ? (
          <WidgetHighlight
            icon={CheckCircle2}
            text={`${summary.today} ${summary.today === 1 ? "entry" : "entries"} today`}
            subtext="Today's reflection logged"
            variant="success"
          />
        ) : summary.total === 0 ? (
          <WidgetHighlight
            icon={CalendarDays}
            text="No entries yet"
            subtext="Open Journal to write your first entry"
            variant="accent"
          />
        ) : (
          <WidgetHighlight
            icon={CalendarDays}
            text="Write about today"
            subtext="Open Journal to log a reflection"
            variant="accent"
          />
        )}
      </div>
    </WidgetCard>
  );
}
