"use client";

import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";

import { useEffect, useState } from "react";
import { AlertTriangle, FileText, PenLine, Sparkles } from "lucide-react";
import WidgetCard from "@/components/dashboard/WidgetCard";
import {
  WidgetHighlight,
  WidgetStat,
} from "@/components/dashboard/widget-primitives";
import { BlogSummary } from "@/modules/blog/types";

export default function BlogWidget() {
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [summary, setSummary] = useState<BlogSummary | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    fetchWidgetSummary("/api/widgets/summary?module_type=blog_post", {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error("Blog summary unavailable");
        }
        const payload = await response.json();
        if (controller.signal.aborted) return;
        setSummary(payload.data || null);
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

  return (
    <WidgetCard
      title="Blog"
      icon={Sparkles}
      loading={loading}
      href="/admin/blog"
    >
      {failed || !summary ? (
        <div className="space-y-3">
          <WidgetStat value="—" label="summary unavailable" />
          <WidgetHighlight
            icon={AlertTriangle}
            text="Blog summary unavailable"
            subtext="Open Blog to retry"
            variant="warning"
          />
        </div>
      ) : (
        <div className="space-y-3">
          <WidgetStat value={summary.published} label="published" />
          {summary.latestPublishedPost ? (
            <WidgetHighlight
              icon={FileText}
              text={summary.latestPublishedPost.title}
              subtext={`${summary.latestPublishedPost.readingTime} min read`}
              variant="accent"
            />
          ) : summary.drafts > 0 ? (
            <WidgetHighlight
              icon={PenLine}
              text={`${summary.drafts} draft${summary.drafts !== 1 ? "s" : ""} ready to shape`}
              subtext="Publish queue"
              variant="warning"
            />
          ) : (
            <WidgetHighlight
              icon={FileText}
              text={
                summary.archived > 0
                  ? `${summary.archived} archived post${summary.archived !== 1 ? "s" : ""}`
                  : "No posts yet"
              }
              subtext={
                summary.archived > 0
                  ? "Consider republishing from archive"
                  : "Draft your first post"
              }
              variant="default"
            />
          )}
        </div>
      )}
    </WidgetCard>
  );
}
