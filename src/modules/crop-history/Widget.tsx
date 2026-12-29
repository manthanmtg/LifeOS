"use client";

import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";

import { useEffect, useState } from "react";
import {
  Wheat,
  TrendingUp,
  TrendingDown,
  Minus,
  AlertTriangle,
} from "lucide-react";
import WidgetCard from "@/components/dashboard/WidgetCard";
import {
  WidgetStat,
  WidgetHighlight,
} from "@/components/dashboard/widget-primitives";
import type { CropHistorySummary } from "./insights";

const INR_FORMATTER = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const formatINR = (val: number) => INR_FORMATTER.format(val);

export default function CropHistoryWidget() {
  const [summary, setSummary] = useState<CropHistorySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    const ac = new AbortController();
    fetchWidgetSummary("/api/widgets/summary?module_type=crop_history", {
      signal: ac.signal,
    })
      .then((r) => {
        if (!r.ok) throw new Error("Crop history summary unavailable");
        return r.json();
      })
      .then((d) => {
        if (!d?.data) throw new Error("Crop history summary missing");
        if (!ac.signal.aborted) {
          setSummary(d.data);
          setHasError(false);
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

  const pctChange =
    summary && summary.prevRevenue > 0
      ? ((summary.latestRevenue - summary.prevRevenue) / summary.prevRevenue) *
        100
      : null;

  const compactCoverage = summary
    ? `${summary.totalCrops} ${summary.totalCrops === 1 ? "crop" : "crops"} · ${summary.totalPeriods} ${summary.totalPeriods === 1 ? "period" : "periods"}`
    : null;

  return (
    <WidgetCard
      title="Crop History"
      icon={Wheat}
      loading={loading}
      href="/admin/crop-history"
      accentColor="success"
    >
      <div className="space-y-3">
        {hasError ? (
          <>
            <WidgetStat value="—" label="crop summary unavailable" />
            <WidgetHighlight
              icon={AlertTriangle}
              text="Unable to load crop summary"
              subtext="Open Crop History to retry"
              variant="warning"
            />
          </>
        ) : summary && summary.latestRevenue > 0 ? (
          <>
            <WidgetStat
              value={formatINR(summary.latestRevenue)}
              label={`${summary.bestCropName} · ${summary.latestPeriod}`}
            />
            {pctChange !== null ? (
              <WidgetHighlight
                icon={
                  pctChange > 0
                    ? TrendingUp
                    : pctChange < 0
                      ? TrendingDown
                      : Minus
                }
                text={`${pctChange > 0 ? "+" : ""}${pctChange.toFixed(1)}% revenue trend`}
                subtext={`${compactCoverage ?? "No history"} · vs ${summary.prevPeriod}`}
                variant={
                  pctChange > 0
                    ? "success"
                    : pctChange < 0
                      ? "danger"
                      : "default"
                }
              />
            ) : (
              <WidgetHighlight
                icon={Wheat}
                text={summary.bestCropName}
                subtext={`Latest performance · ${compactCoverage ?? "No history"}`}
                variant="success"
              />
            )}
          </>
        ) : (
          <div className="space-y-3">
            <WidgetStat value="0" label="revenue data" />
            <WidgetHighlight
              icon={Wheat}
              text={
                summary && summary.totalPeriods > 0
                  ? "No revenue data"
                  : "No records yet"
              }
              subtext={
                summary && summary.totalPeriods > 0
                  ? "Add revenue data to see trends"
                  : "Add crop data to see trends"
              }
            />
          </div>
        )}
      </div>
    </WidgetCard>
  );
}
