"use client";
import { MapPin } from "lucide-react";
import { useState, useEffect } from "react";
import WidgetCard from "@/components/dashboard/WidgetCard";
import {
  WidgetStat,
  WidgetMiniStats,
} from "@/components/dashboard/widget-primitives";
import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";

export default function PlacesWidget() {
  const [summary, setSummary] = useState<{
    explore: number;
    visited: number;
    favourites: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const ac = new AbortController();
    fetchWidgetSummary("/api/widgets/summary?module_type=place", {
      signal: ac.signal,
    })
      .then(async (r) => {
        if (!r.ok) return;
        const { data } = await r.json();
        if (!ac.signal.aborted) setSummary(data);
      })
      .catch(() => {
        if (!ac.signal.aborted) setSummary(null);
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });
    return () => ac.abort();
  }, []);
  return (
    <WidgetCard
      title="Places"
      icon={MapPin}
      href="/admin/places"
      loading={loading}
    >
      <div className="space-y-3">
        <WidgetStat
          value={summary?.explore ?? "—"}
          label={summary ? "places to explore" : "Summary unavailable"}
        />
        {summary && (
          <WidgetMiniStats
            stats={[
              { label: "Visited", value: summary.visited },
              { label: "Favourites", value: summary.favourites },
            ]}
          />
        )}
      </div>
    </WidgetCard>
  );
}
