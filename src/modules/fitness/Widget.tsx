"use client";

import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";

import { useEffect, useState } from "react";
import { Dumbbell } from "lucide-react";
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
      <WidgetStat
        value={summary?.count ?? "—"}
        label={summary ? "workouts this week" : "fitness summary unavailable"}
      />
      {summary?.latest && (
        <WidgetHighlight
          icon={Dumbbell}
          text={summary.latest.title}
          subtext={formatFitnessDate(summary.latest.date)}
          variant="default"
        />
      )}
    </WidgetCard>
  );
}
