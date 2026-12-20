"use client";
import { useEffect, useState } from "react";
import { PenLine, Star } from "lucide-react";
import WidgetCard from "@/components/dashboard/WidgetCard";
import {
  WidgetStat,
  WidgetHighlight,
} from "@/components/dashboard/widget-primitives";
import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";

interface Summary {
  total: number;
  latest: { id: string; name: string; is_favorite: boolean } | null;
}
export default function WhiteboardWidget() {
  const [summary, set] = useState<Summary | null>(null);
  const [loading, wait] = useState(true);
  useEffect(() => {
    const ac = new AbortController();
    fetchWidgetSummary("/api/widgets/summary?module_type=whiteboard_note", {
      signal: ac.signal,
    })
      .then(async (r) => {
        if (!r.ok) return;
        const { data } = await r.json();
        if (!ac.signal.aborted) set(data);
      })
      .catch(() => {})
      .finally(() => {
        if (!ac.signal.aborted) wait(false);
      });
    return () => ac.abort();
  }, []);
  const latest = summary?.latest;
  return (
    <WidgetCard
      title="Whiteboard"
      icon={PenLine}
      loading={loading}
      href={
        latest?.id
          ? "/admin/whiteboard?id=" + encodeURIComponent(latest.id)
          : "/admin/whiteboard"
      }
    >
      <div className="space-y-3">
        <WidgetStat value={summary?.total ?? "—"} label="whiteboards" />
        <WidgetHighlight
          icon={latest?.is_favorite ? Star : PenLine}
          text={
            latest?.name ??
            (summary ? "Create your first board" : "Boards unavailable")
          }
          subtext={
            latest
              ? latest.is_favorite
                ? "Open favorite"
                : "Open last edited board"
              : undefined
          }
          variant={latest?.is_favorite ? "warning" : "default"}
        />
      </div>
    </WidgetCard>
  );
}
