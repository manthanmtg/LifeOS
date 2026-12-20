"use client";

import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";

import { memo, useState, useEffect } from "react";
import { AlertTriangle, Presentation } from "lucide-react";
import { motion } from "framer-motion";
import WidgetCard from "@/components/dashboard/WidgetCard";
import {
  WidgetStat,
  WidgetHighlight,
} from "@/components/dashboard/widget-primitives";
import { FORMAT_LABELS } from "./types";

interface DeckSummary {
  total: number;
  publicDecks: number;
  uniqueTopics: number;
  latest: {
    payload: {
      title: string;
      format: string;
    };
    created_at: string;
  } | null;
}

const SlidesWidget = memo(function SlidesWidget() {
  const [summary, setSummary] = useState<DeckSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    const ac = new AbortController();
    fetchWidgetSummary("/api/widgets/summary?module_type=deck", {
      signal: ac.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error("Summary request failed");
        return res.json();
      })
      .then((data) => {
        if (!data.data) throw new Error("Missing deck summary");
        if (!ac.signal.aborted) setSummary(data.data);
      })
      .catch(() => {
        if (!ac.signal.aborted) setHasError(true);
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });
    return () => ac.abort();
  }, []);

  return (
    <WidgetCard
      title="Slides"
      icon={Presentation}
      loading={loading}
      href="/admin/slides"
    >
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: "easeOut" }}
        className="space-y-3"
      >
        <WidgetStat
          value={hasError ? "—" : (summary?.total ?? 0)}
          label={hasError ? "deck summary unavailable" : "decks uploaded"}
        />
        {hasError ? (
          <WidgetHighlight
            icon={AlertTriangle}
            text="Unable to load decks"
            subtext="Open Slides to retry"
            variant="warning"
          />
        ) : summary?.latest ? (
          <WidgetHighlight
            icon={Presentation}
            text={summary.latest.payload.title}
            subtext={`Latest • ${FORMAT_LABELS[summary.latest.payload.format] || summary.latest.payload.format.toUpperCase()}`}
          />
        ) : (
          <WidgetHighlight icon={Presentation} text="No decks yet" />
        )}
      </motion.div>
    </WidgetCard>
  );
});

export default SlidesWidget;
