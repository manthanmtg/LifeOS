"use client";

import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";

import { useState, useEffect } from "react";
import { BookOpen, ArrowUpCircle, Inbox, AlertTriangle } from "lucide-react";
import { motion } from "framer-motion";
import WidgetCard from "@/components/dashboard/WidgetCard";
import {
  WidgetStat,
  WidgetHighlight,
} from "@/components/dashboard/widget-primitives";

interface ReadingSummary {
  unreadCount: number;
  highPriorityCount: number;
  topPriority: { title: string } | null;
}

const EMPTY_SUMMARY: ReadingSummary = {
  unreadCount: 0,
  highPriorityCount: 0,
  topPriority: null,
};

export default function ReadingWidget() {
  const [summary, setSummary] = useState<ReadingSummary>(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchWidgetSummary("/api/widgets/summary?module_type=reading_item", {
      signal: controller.signal,
    })
      .then((r) => {
        if (!r.ok) throw new Error("Reading summary request failed");
        return r.json();
      })
      .then((data) => {
        if (!data.data) throw new Error("Reading summary missing");
        if (!controller.signal.aborted) setSummary(data.data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setHasError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  return (
    <WidgetCard
      title="Reading"
      icon={BookOpen}
      loading={loading}
      href="/admin/reading"
    >
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: "easeOut" }}
        className="space-y-3"
      >
        <WidgetStat
          value={hasError ? "—" : summary.unreadCount}
          label={hasError ? "reading summary unavailable" : "in queue"}
        />

        {hasError ? (
          <WidgetHighlight
            icon={AlertTriangle}
            text="Unable to load reading summary"
            subtext="Open Reading to retry"
            variant="warning"
          />
        ) : summary.topPriority ? (
          <WidgetHighlight
            icon={ArrowUpCircle}
            text={summary.topPriority.title}
            variant="danger"
            subtext={`${summary.highPriorityCount} high priority ${
              summary.highPriorityCount === 1 ? "item" : "items"
            }`}
          />
        ) : (
          <WidgetHighlight
            icon={Inbox}
            text={summary.unreadCount > 0 ? "No high priority" : "Queue empty"}
            subtext={
              summary.unreadCount > 0
                ? "Open Reading to pick your next read"
                : "Save a link to read later"
            }
            variant="default"
          />
        )}
      </motion.div>
    </WidgetCard>
  );
}
