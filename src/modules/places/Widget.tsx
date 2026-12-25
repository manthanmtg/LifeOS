"use client";

import { AlertTriangle, Heart, MapPin, MapPinCheck } from "lucide-react";
import { useState, useEffect } from "react";
import WidgetCard from "@/components/dashboard/WidgetCard";
import {
  WidgetHighlight,
  WidgetStat,
  WidgetMiniStats,
} from "@/components/dashboard/widget-primitives";
import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";

interface PlacesSummary {
  explore: number;
  visited: number;
  favourites: number;
}

export default function PlacesWidget() {
  const [summary, setSummary] = useState<PlacesSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    const ac = new AbortController();
    fetchWidgetSummary("/api/widgets/summary?module_type=place", {
      signal: ac.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw new Error(`Summary request failed: ${r.status}`);
        const { data } = await r.json();
        if (!ac.signal.aborted) {
          setSummary(data ?? null);
          setHasError(!data);
        }
      })
      .catch(() => {
        if (!ac.signal.aborted) {
          setSummary(null);
          setHasError(true);
        }
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });
    return () => ac.abort();
  }, []);

  const isEmpty =
    summary !== null &&
    summary.explore === 0 &&
    summary.visited === 0 &&
    summary.favourites === 0;

  return (
    <WidgetCard
      title="Places"
      icon={MapPin}
      href="/admin/places"
      loading={loading}
    >
      <div className="space-y-3">
        {hasError || !summary ? (
          <>
            <WidgetStat value="—" label="places summary unavailable" />
            <WidgetHighlight
              icon={AlertTriangle}
              text="Unable to load places summary"
              subtext="Open Places to retry"
              variant="warning"
            />
          </>
        ) : (
          <>
            <WidgetStat
              value={summary.explore}
              label={
                summary.explore === 1 ? "place to explore" : "places to explore"
              }
            />
            {isEmpty ? (
              <WidgetHighlight
                icon={MapPin}
                text="No places saved yet"
                subtext="Add a spot to start your list."
              />
            ) : (
              <WidgetMiniStats
                stats={[
                  {
                    label: "Visited",
                    value: summary.visited,
                    icon: MapPinCheck,
                    color: "success",
                  },
                  {
                    label: "Favourites",
                    value: summary.favourites,
                    icon: Heart,
                    color: "accent",
                  },
                ]}
              />
            )}
          </>
        )}
      </div>
    </WidgetCard>
  );
}
