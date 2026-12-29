"use client";
import { useState, useEffect } from "react";
import { AlertTriangle, CalendarDays, Umbrella } from "lucide-react";
import WidgetCard from "@/components/dashboard/WidgetCard";
import {
  WidgetHighlight,
  WidgetStat,
} from "@/components/dashboard/widget-primitives";
import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";

export default function InsuranceWidget() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<{
    active: number;
    next: { date: string; kind: string } | null;
    overdue: boolean;
  }>();
  useEffect(() => {
    const controller = new AbortController();
    fetchWidgetSummary("/api/widgets/summary?module_type=insurance_policy", {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (res.ok) {
          const body = await res.json();
          if (!controller.signal.aborted) setData(body.data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);
  return (
    <WidgetCard
      title="Insurance"
      icon={Umbrella}
      href="/admin/insurance"
      loading={loading}
    >
      {data ? (
        <div className="space-y-3">
          <WidgetStat
            value={data.active}
            label={data.active === 1 ? "active policy" : "active policies"}
          />
          <WidgetHighlight
            icon={data.overdue ? AlertTriangle : CalendarDays}
            text={
              data.next
                ? data.next.kind + " · " + data.next.date
                : "No upcoming dates"
            }
            subtext={data.overdue ? "Overdue" : undefined}
            variant={
              data.overdue ? "warning" : data.next ? "accent" : "default"
            }
          />
        </div>
      ) : (
        <div className="space-y-3">
          <WidgetStat value="—" label="summary unavailable" />
          <WidgetHighlight
            icon={AlertTriangle}
            text="Insurance summary unavailable"
            subtext="Open Insurance to retry"
            variant="warning"
          />
        </div>
      )}
    </WidgetCard>
  );
}
