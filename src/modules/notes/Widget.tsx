"use client";
import { useEffect, useState } from "react";
import { AlertTriangle, FileText, NotebookPen } from "lucide-react";
import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";
import WidgetCard from "@/components/dashboard/WidgetCard";
import {
  WidgetHighlight,
  WidgetList,
  WidgetStat,
} from "@/components/dashboard/widget-primitives";

export default function NotesWidget() {
  const [summary, setSummary] = useState<{
    total: number;
    selected: string[];
  } | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    fetchWidgetSummary("/api/widgets/summary?module_type=note", {
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) {
          throw new Error("Notes summary unavailable");
        }
        return res.json();
      })
      .then((payload) => {
        if (controller.signal.aborted) return;
        setSummary(payload?.data || null);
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
      title="Notes"
      icon={NotebookPen}
      loading={loading}
      href={
        !failed && summary?.selected.length
          ? "/admin/notes?dashboard=1"
          : "/admin/notes"
      }
    >
      {failed || !summary ? (
        <div className="space-y-3">
          <WidgetStat value="—" label="notes summary unavailable" />
          <WidgetHighlight
            icon={AlertTriangle}
            text="Notes unavailable"
            subtext="Open Notes to retry"
            variant="warning"
          />
        </div>
      ) : (
        <div className="space-y-3">
          <WidgetStat
            value={summary.total}
            label={summary.total === 1 ? "active note" : "active notes"}
          />
          <WidgetList
            items={
              summary.selected.length
                ? summary.selected.map((label) => ({ label, icon: FileText }))
                : [
                    {
                      label:
                        summary.total === 0
                          ? "Create your first note"
                          : "Choose notes with the dashboard icon",
                    },
                  ]
            }
          />
        </div>
      )}
    </WidgetCard>
  );
}
