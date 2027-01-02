"use client";

import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";

import { useEffect, useState } from "react";
import { AlertTriangle, Dumbbell } from "lucide-react";
import WidgetCard from "@/components/dashboard/WidgetCard";
import {
  WidgetHighlight,
  WidgetStat,
} from "@/components/dashboard/widget-primitives";
import { formatFitnessDate, localFitnessDate } from "./history";

type Summary = {
  count: number;
  latest: { title: string; date: string } | null;
};

export default function FitnessWidget() {
  const [summary, setSummary] = useState<Summary>();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    fetchWidgetSummary(
      `/api/widgets/summary?module_type=fitness_workout&date=${localFitnessDate()}`,
      {
        signal: controller.signal,
      },
    )
      .then((response) => {
        if (!response.ok) throw new Error("Fitness summary unavailable");
        return response.json();
      })
      .then(({ data }: { data: Summary }) => {
        if (!controller.signal.aborted) setSummary(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setSummary(undefined);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  return (
    <WidgetCard
      title="Fitness"
      icon={Dumbbell}
      href="/admin/fitness"
      loading={loading}
    >
      <div className="space-y-3">
        <WidgetStat
          value={summary?.count ?? "—"}
          label={
            summary
              ? summary.count === 1
                ? "workout this week"
                : "workouts this week"
              : "fitness summary unavailable"
          }
        />
        {!summary ? (
          <WidgetHighlight
            icon={AlertTriangle}
            text="Fitness unavailable"
            subtext="Open Fitness to retry"
            variant="warning"
          />
        ) : summary.latest ? (
          <WidgetHighlight
            icon={Dumbbell}
            text={summary.latest.title}
            subtext={formatFitnessDate(summary.latest.date)}
            variant="default"
          />
        ) : (
          <WidgetHighlight
            icon={Dumbbell}
            text="No workouts logged yet"
            subtext="Open Fitness to log a session"
            variant="default"
          />
        )}
      </div>
    </WidgetCard>
  );
}
