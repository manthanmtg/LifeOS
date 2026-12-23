"use client";
import { useEffect, useState } from "react";
import { Plane, MapPin } from "lucide-react";
import WidgetCard from "@/components/dashboard/WidgetCard";
import {
  WidgetHighlight,
  WidgetStat,
} from "@/components/dashboard/widget-primitives";
import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";
import { range, type Trip } from "./model";

export default function TripsWidget() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<{
    count: number;
    first: Pick<Trip, "title" | "start" | "end"> | null;
  }>();
  useEffect(() => {
    const controller = new AbortController();
    fetchWidgetSummary("/api/widgets/summary?module_type=trip", {
      signal: controller.signal,
    })
      .then(async (r) => {
        if (r.ok) {
          const body = await r.json();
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
      loading={loading}
      href="/admin/trips"
      title="Trips"
      icon={Plane}
    >
      <div className="space-y-3">
        <WidgetStat
          value={data?.count ?? "—"}
          label={
            !data
              ? "Summary unavailable"
              : data.count === 1
                ? "current or upcoming trip"
                : "current or upcoming trips"
          }
        />
        {data && (
          <WidgetHighlight
            icon={MapPin}
            text={data.first?.title ?? "Plan your next trip"}
            subtext={data.first ? range(data.first) : undefined}
            variant="accent"
          />
        )}
      </div>
    </WidgetCard>
  );
}
