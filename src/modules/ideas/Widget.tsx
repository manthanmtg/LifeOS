"use client";

import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";

import { useState, useEffect } from "react";
import { Lightbulb, AlertTriangle, CheckCheck } from "lucide-react";
import { motion } from "framer-motion";
import WidgetCard from "@/components/dashboard/WidgetCard";
import {
  WidgetStat,
  WidgetHighlight,
} from "@/components/dashboard/widget-primitives";

interface IdeaSummary {
  total: number;
  reviewCount: number;
  promoted: number;
  exploring: number;
  spotlightTitle?: string;
  spotlightStatus?: string;
}

export default function IdeasWidget() {
  const [summary, setSummary] = useState<IdeaSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    const ac = new AbortController();

    fetchWidgetSummary("/api/widgets/summary?module_type=idea", {
      signal: ac.signal,
    })
      .then((r) => {
        if (!r.ok) throw new Error("Failed to load ideas summary");
        return r.json();
      })
      .then((data) => {
        if (!data.data) throw new Error("Missing ideas summary");
        if (!ac.signal.aborted) setSummary(data.data);
      })
      .catch(() => {
        if (!ac.signal.aborted) setLoadError(true);
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });
    return () => ac.abort();
  }, []);

  const totalIdeas = summary?.total ?? 0;
  const reviewCount = summary?.reviewCount ?? 0;
  const promotedCount = summary?.promoted ?? 0;
  const exploringCount = summary?.exploring ?? 0;
  const spotlightTitle = summary?.spotlightTitle;
  const spotlightStatus = summary?.spotlightStatus;
  const hasIdeas = totalIdeas > 0;

  const detailText = loadError
    ? "Idea metrics unavailable"
    : hasIdeas && reviewCount > 0
      ? reviewCount === 1
        ? "1 idea needs review"
        : `${reviewCount} ideas need review`
      : hasIdeas
        ? exploringCount > 0
          ? exploringCount === 1
            ? "1 idea is exploring"
            : `${exploringCount} ideas are exploring`
          : "Review queue is clear"
        : "No ideas yet";

  const detailSubtext = loadError
    ? "Open Ideas to retry"
    : hasIdeas
      ? spotlightTitle
        ? `Spotlight · ${spotlightTitle}${spotlightStatus ? ` · ${spotlightStatus}` : ""}`
        : "All ideas archived"
      : "Capture your first idea";

  const detailIcon = loadError
    ? AlertTriangle
    : reviewCount > 0
      ? CheckCheck
      : Lightbulb;

  const detailVariant = loadError
    ? "warning"
    : !hasIdeas
      ? "accent"
      : reviewCount > 0
        ? "warning"
        : promotedCount > 0
          ? "success"
          : "accent";

  return (
    <WidgetCard
      title="Ideas"
      icon={Lightbulb}
      loading={loading}
      href={reviewCount > 0 ? "/admin/ideas?view=review" : "/admin/ideas"}
    >
      <motion.div
        className="min-w-0 space-y-3"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
      >
        <WidgetStat
          value={loadError ? "—" : totalIdeas}
          label={
            !loadError && totalIdeas === 1 ? "captured idea" : "captured ideas"
          }
        />
        <WidgetHighlight
          icon={detailIcon}
          text={detailText}
          subtext={detailSubtext}
          variant={detailVariant}
        />
      </motion.div>
    </WidgetCard>
  );
}
