"use client";

import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";

import { useEffect, useState } from "react";
import { AlertTriangle, Gift, Sparkles } from "lucide-react";
import WidgetCard from "@/components/dashboard/WidgetCard";
import {
  WidgetHighlight,
  WidgetStat,
} from "@/components/dashboard/widget-primitives";
import { useModuleSettings } from "@/hooks/useModuleSettings";
import { formatWishlistMoney } from "./helpers";
import {
  PRIORITY_LABELS,
  WISHLIST_DEFAULTS,
  type WishlistPriority,
  type WishlistSettings,
} from "./types";

interface WishlistSummary {
  listCount: number;
  activeCount: number;
  mustHaveCount: number;
  purchasedCount: number;
  topPriority: {
    title: string;
    price: number | null;
    currency: string;
    priority: WishlistPriority;
    listTitle: string | null;
  } | null;
}

export default function WishlistWidget() {
  const { settings } = useModuleSettings<WishlistSettings>(
    "wishlistSettings",
    WISHLIST_DEFAULTS,
  );
  const [summary, setSummary] = useState<WishlistSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    fetchWidgetSummary("/api/widgets/summary?module_type=wishlist_list", {
      signal: controller.signal,
    })
      .then(async (response) => {
        const body = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok) {
          throw new Error(body.error || "Wishlist summary unavailable");
        }
        setSummary(body.data);
        setFailed(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, []);

  const topSubtext = summary?.topPriority
    ? [
        PRIORITY_LABELS[summary.topPriority.priority],
        summary.topPriority.listTitle,
        summary.topPriority.price !== null
          ? formatWishlistMoney(
              summary.topPriority.price,
              summary.topPriority.currency,
              settings.numberFormat,
            )
          : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : undefined;

  return (
    <WidgetCard
      title="Wishlist"
      icon={Gift}
      loading={loading}
      href="/admin/wishlist"
    >
      {failed || !summary ? (
        <div className="space-y-3">
          <WidgetStat value="—" label="summary unavailable" />
          <WidgetHighlight
            icon={AlertTriangle}
            text="Wishlist summary unavailable"
            subtext="Open Wishlist to retry"
            variant="warning"
          />
        </div>
      ) : (
        <div className="space-y-3">
          <WidgetStat
            value={summary.activeCount}
            label={summary.activeCount === 1 ? "active wish" : "active wishes"}
          />
          {summary.topPriority ? (
            <WidgetHighlight
              icon={Sparkles}
              text={summary.topPriority.title}
              subtext={topSubtext}
              variant={
                summary.topPriority.priority === "must_have" ||
                summary.topPriority.priority === "high"
                  ? "warning"
                  : "accent"
              }
            />
          ) : (
            <WidgetHighlight
              icon={Gift}
              text={
                summary.listCount > 0
                  ? "No active wishes yet"
                  : "Start your first wishlist"
              }
              subtext="Open Wishlist to add items or lists"
              variant="accent"
            />
          )}
        </div>
      )}
    </WidgetCard>
  );
}
