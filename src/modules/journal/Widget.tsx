"use client";
import { useEffect, useState } from "react";
import { BookHeart, CalendarDays } from "lucide-react";
import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";
import WidgetCard from "@/components/dashboard/WidgetCard";
import {
  WidgetStat,
  WidgetList,
} from "@/components/dashboard/widget-primitives";

export default function JournalWidget() {
  const [summary, setSummary] = useState<{ total: number; today: number }>();
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    fetchWidgetSummary("/api/widgets/summary?module_type=journal_entry", {
      signal: controller.signal,
    })
      .then((res) => res.json())
      .then(({ data }) => {
        if (!controller.signal.aborted) setSummary(data);
      })
      .catch(() => {})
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
          label={summary?.total === 1 ? "entry" : "entries"}
        />
        <WidgetList
          items={[
            {
              icon: CalendarDays,
              label: !summary
                ? "Journal unavailable"
                : summary.today
                  ? `${summary.today} today`
                  : "Write about today",
            },
          ]}
        />
      </div>
    </WidgetCard>
  );
}
