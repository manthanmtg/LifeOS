"use client";

import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";

import { useEffect, useState, useMemo } from "react";
import { AlertTriangle, CloudRain, Droplets } from "lucide-react";
import { useModuleSettings } from "@/hooks/useModuleSettings";
import WidgetCard from "@/components/dashboard/WidgetCard";
import {
  WidgetHighlight,
  WidgetStat,
} from "@/components/dashboard/widget-primitives";
import type { RainDisplayUnit, RainSummary } from "./types";
import {
  CONVERSION_FROM_MM,
  DISPLAY_UNIT_LABELS,
  formatRainDisplay,
} from "./utils";

export default function RainTrackerWidget() {
  const { settings } = useModuleSettings<{ defaultUnit: RainDisplayUnit }>(
    "rainTrackerSettings",
    { defaultUnit: "mm" },
  );
  const displayUnit = settings.defaultUnit || "mm";

  const [data, setData] = useState<RainSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    const ac = new AbortController();
    fetchWidgetSummary("/api/widgets/summary?module_type=rain_entry", {
      signal: ac.signal,
    })
      .then((r) => {
        if (!r.ok) throw new Error(`Summary request failed: ${r.status}`);
        return r.json();
      })
      .then((d) => {
        if (!d.data) throw new Error("Missing rainfall summary");
        if (!ac.signal.aborted) setData(d.data);
      })
      .catch(() => {
        if (!ac.signal.aborted) setHasError(true);
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });
    return () => ac.abort();
  }, []);

  const stats = useMemo(() => {
    const rate = CONVERSION_FROM_MM[displayUnit];
    if (!data)
      return {
        last7: formatRainDisplay(0, displayUnit),
        last30: formatRainDisplay(0, displayUnit),
        latestEntryLabel: "None",
        rainyDaysLabel: "0 rainy days",
      };
    return {
      last7: formatRainDisplay(data.last7Mm * rate, displayUnit),
      last30: formatRainDisplay(data.last30Mm * rate, displayUnit),
      latestEntryLabel: data.latestEntryDate
        ? new Date(data.latestEntryDate).toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
          })
        : "None",
      rainyDaysLabel: `${data.rainyDays} rainy ${data.rainyDays === 1 ? "day" : "days"}`,
    };
  }, [data, displayUnit]);

  return (
    <WidgetCard
      title="Precipitation"
      icon={CloudRain}
      loading={loading}
      href="/admin/rain-tracker"
    >
      <div className="space-y-3">
        <WidgetStat
          value={hasError ? "—" : stats.last7}
          label={
            hasError
              ? "rainfall summary unavailable"
              : `Last 7 days (${DISPLAY_UNIT_LABELS[displayUnit]})`
          }
        />
        {hasError ? (
          <WidgetHighlight
            icon={AlertTriangle}
            text="Unable to load rainfall summary"
            subtext="Open Rain Tracker to retry"
            variant="warning"
          />
        ) : data?.latestEntryDate ? (
          <WidgetHighlight
            icon={Droplets}
            text={`Latest log ${stats.latestEntryLabel}`}
            subtext={`${stats.last30} in 30 days • ${stats.rainyDaysLabel} total`}
            variant="accent"
          />
        ) : (
          <WidgetHighlight
            icon={CloudRain}
            text="No rainfall logged yet"
            subtext="Add an entry to start tracking trends."
          />
        )}
      </div>
    </WidgetCard>
  );
}
