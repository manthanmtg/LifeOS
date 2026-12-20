"use client";
import { useEffect, useState } from "react";
import { NotebookPen, FileText } from "lucide-react";
import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";
import WidgetCard from "@/components/dashboard/WidgetCard";
import {
  WidgetStat,
  WidgetList,
} from "@/components/dashboard/widget-primitives";

export default function NotesWidget() {
  const [summary, setSummary] = useState<{
    total: number;
    selected: string[];
  }>();
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    fetchWidgetSummary("/api/widgets/summary?module_type=note", {
      signal: controller.signal,
    })
      .then((res) => res.json())
      .then(({ data }) => {
        if (!controller.signal.aborted) setSummary(data);
      })
      .catch(() => {})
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
        summary?.selected.length ? "/admin/notes?dashboard=1" : "/admin/notes"
      }
    >
      <div className="space-y-3">
        <WidgetStat value={summary?.total ?? "—"} label="active notes" />
        <WidgetList
          items={
            summary?.selected.length
              ? summary.selected.map((label) => ({ label, icon: FileText }))
              : [
                  {
                    label: !summary
                      ? "Notes unavailable"
                      : summary.total === 0
                        ? "Create your first note"
                        : "Choose notes with the dashboard icon",
                  },
                ]
          }
        />
      </div>
    </WidgetCard>
  );
}
