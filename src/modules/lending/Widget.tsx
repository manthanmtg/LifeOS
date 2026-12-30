"use client";

import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";

import { useEffect, useState } from "react";
import { CircleAlert, HandCoins } from "lucide-react";
import WidgetCard from "@/components/dashboard/WidgetCard";
import {
  WidgetHighlight,
  WidgetStat,
} from "@/components/dashboard/widget-primitives";
import { formatAmount, LENDING_TYPE } from "./model";

interface Summary {
  totalOutstanding: number;
  openCount: number;
}

export default function LendingWidget() {
  const [summary, setSummary] = useState<Summary>();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    fetchWidgetSummary(`/api/widgets/summary?module_type=${LENDING_TYPE}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (response.ok) {
          const { data } = await response.json();
          if (!controller.signal.aborted) setSummary(data);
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
      title="Lending"
      href="/admin/lending"
      icon={HandCoins}
      loading={loading}
    >
      {summary ? (
        <div className="space-y-3">
          <WidgetStat
            value={formatAmount(summary.totalOutstanding)}
            label="Total outstanding"
          />
          <WidgetHighlight
            icon={HandCoins}
            text={
              summary.openCount === 0
                ? "No open loans"
                : `${summary.openCount} open ${summary.openCount === 1 ? "loan" : "loans"}`
            }
            subtext={
              summary.openCount === 0
                ? "Open Lending to record or review loans"
                : undefined
            }
            variant={summary.openCount > 0 ? "accent" : "default"}
          />
        </div>
      ) : (
        <div className="space-y-3">
          <WidgetStat value="—" label="summary unavailable" />
          <WidgetHighlight
            icon={CircleAlert}
            text="Unable to load lending summary"
            subtext="Open Lending to retry"
            variant="warning"
          />
        </div>
      )}
    </WidgetCard>
  );
}
