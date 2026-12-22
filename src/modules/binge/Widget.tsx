"use client";

import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";

import { useState, useEffect, memo } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, Tv, Play } from "lucide-react";
import WidgetCard from "@/components/dashboard/WidgetCard";
import {
  WidgetStat,
  WidgetHighlight,
} from "@/components/dashboard/widget-primitives";

interface BingeSummary {
  total: number;
  watchingCount: number;
  latest: {
    title: string;
    current_season?: number;
    current_episode?: number;
  } | null;
}

const EMPTY_SUMMARY: BingeSummary = {
  total: 0,
  watchingCount: 0,
  latest: null,
};

export default memo(function BingeWidget() {
  const [summary, setSummary] = useState<BingeSummary>(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchWidgetSummary("/api/widgets/summary?module_type=binge_item", {
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) {
          throw new Error("Failed to load binge summary");
        }
        return res.json();
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setLoadError(false);
        setSummary(data.data || EMPTY_SUMMARY);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  return (
    <WidgetCard title="Binge" icon={Tv} loading={loading} href="/admin/binge">
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: "easeOut" }}
      >
        <div className="space-y-3">
          {loadError ? (
            <>
              <WidgetStat value="—" label="summary unavailable" />
              <WidgetHighlight
                icon={AlertTriangle}
                text="Binge summary unavailable"
                subtext="Open Binge to verify data and retry."
                variant="danger"
              />
            </>
          ) : (
            <>
              <WidgetStat
                value={summary.watchingCount}
                label="currently watching"
              />
              {summary.latest ? (
                <WidgetHighlight
                  icon={Play}
                  text={summary.latest.title}
                  variant="accent"
                  subtext={
                    summary.latest.current_season
                      ? `S${summary.latest.current_season}${summary.latest.current_episode ? ` · E${summary.latest.current_episode}` : ""}`
                      : undefined
                  }
                />
              ) : (
                <WidgetHighlight
                  icon={Tv}
                  text={
                    summary.total > 0 ? "No active watch" : "Nothing queued up"
                  }
                  subtext={
                    summary.total > 0
                      ? "Open an item to resume progress"
                      : "Add a title to build your watch list"
                  }
                />
              )}
            </>
          )}
        </div>
      </motion.div>
    </WidgetCard>
  );
});
