"use client";

import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";

import { useState, useEffect } from "react";
import { AlertTriangle, Library, BookOpen } from "lucide-react";
import { motion } from "framer-motion";
import WidgetCard from "@/components/dashboard/WidgetCard";
import {
  WidgetStat,
  WidgetHighlight,
} from "@/components/dashboard/widget-primitives";

interface BookshelfSummary {
  total: number;
  completedCount: number;
  avgRating: number;
  pagesRead: number;
  current: {
    title: string;
    author: string;
    progress: number;
  } | null;
}

function formatIdleSubtext(summary: BookshelfSummary) {
  if (summary.total === 0) return "Add your first book to begin";
  const parts: string[] = [];
  if (summary.pagesRead > 0) {
    const pages =
      summary.pagesRead >= 1000
        ? `${(summary.pagesRead / 1000).toFixed(1)}k`
        : summary.pagesRead.toLocaleString();
    parts.push(`${pages} ${summary.pagesRead === 1 ? "page" : "pages"} read`);
  }
  if (summary.avgRating > 0) {
    parts.push(`${summary.avgRating.toFixed(1)}★ avg`);
  }
  return parts.length > 0
    ? parts.join(" · ")
    : "Start one to see your spotlight.";
}

export default function BookshelfWidget() {
  const [summary, setSummary] = useState<BookshelfSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    const ac = new AbortController();
    fetchWidgetSummary("/api/widgets/summary?module_type=book", {
      signal: ac.signal,
    })
      .then((r) => {
        if (!r.ok) {
          throw new Error(`Summary request failed: ${r.status}`);
        }
        return r.json();
      })
      .then((data) => {
        if (ac.signal.aborted) return;
        setSummary(data.data ?? null);
        setHasError(false);
      })
      .catch((error) => {
        if (ac.signal.aborted || (error as Error).name === "AbortError") {
          return;
        }
        setHasError(true);
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });
    return () => ac.abort();
  }, []);

  const total = summary?.total ?? 0;

  return (
    <WidgetCard
      title="Library"
      icon={Library}
      loading={loading}
      href="/admin/bookshelf"
    >
      {loading ? null : hasError || !summary ? (
        <motion.div
          className="space-y-3"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
        >
          <WidgetStat value="—" label="bookshelf summary unavailable" />
          <WidgetHighlight
            icon={AlertTriangle}
            text="Unable to load bookshelf summary"
            subtext="Open Library to retry"
            variant="warning"
          />
        </motion.div>
      ) : (
        <motion.div
          className="space-y-3"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
        >
          <WidgetStat
            value={total}
            label={`${summary.completedCount} completed`}
          />
          {summary.current ? (
            <WidgetHighlight
              icon={BookOpen}
              text={summary.current.title}
              subtext={`${summary.current.progress}% · ${summary.current.author}`}
              variant="accent"
            />
          ) : (
            <WidgetHighlight
              icon={BookOpen}
              text={summary.total > 0 ? "No book in progress" : "No books yet"}
              subtext={formatIdleSubtext(summary)}
              variant="default"
            />
          )}
        </motion.div>
      )}
    </WidgetCard>
  );
}
