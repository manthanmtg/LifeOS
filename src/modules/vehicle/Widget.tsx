"use client";

import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";

import { useState, useEffect } from "react";
import { Car, AlertTriangle } from "lucide-react";
import { motion } from "framer-motion";
import WidgetCard from "@/components/dashboard/WidgetCard";
import {
  WidgetStat,
  WidgetHighlight,
} from "@/components/dashboard/widget-primitives";
import { WidgetSkeleton } from "@/components/ui/Skeletons";

interface VehicleSummary {
  total: number;
  alertCount: number;
}

export default function VehicleWidget() {
  const [summary, setSummary] = useState<VehicleSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const loadSummary = async () => {
      setLoading(true);
      setHasError(false);
      try {
        const response = await fetchWidgetSummary(
          "/api/widgets/summary?module_type=vehicle",
          {
            signal: controller.signal,
          },
        );
        const data = await response.json();
        setSummary(response.ok === false ? null : data.data || null);
        if (response.ok === false) {
          setHasError(true);
        }
      } catch (error) {
        if ((error as { name?: string } | null)?.name === "AbortError") return;
        setHasError(true);
      } finally {
        setLoading(false);
      }
    };

    loadSummary();

    return () => {
      controller.abort();
    };
  }, []);

  const summaryReady = !loading && summary;
  const noVehicles = summaryReady ? summary.total === 0 : false;

  return (
    <WidgetCard
      title="Vehicles"
      icon={Car}
      loading={loading}
      href="/admin/vehicle"
    >
      {loading ? (
        <WidgetSkeleton />
      ) : hasError || !summary ? (
        <div className="space-y-3">
          <WidgetStat value="—" label="vehicle summary unavailable" />
          <WidgetHighlight
            icon={AlertTriangle}
            text="Unable to load vehicle summary"
            subtext="Please refresh to retry"
            variant="warning"
          />
        </div>
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="space-y-3"
        >
          <WidgetStat
            value={summary.total}
            label={summary.total === 1 ? "vehicle tracked" : "vehicles tracked"}
          />
          {noVehicles ? (
            <WidgetHighlight
              icon={Car}
              text="No vehicles added yet"
              subtext="Service, fuel, and expiry reminders will show up here"
              variant="accent"
            />
          ) : summary.alertCount > 0 ? (
            <WidgetHighlight
              icon={AlertTriangle}
              text={`${summary.alertCount} expiry/service alert${summary.alertCount !== 1 ? "s" : ""}`}
              variant="warning"
            />
          ) : (
            <WidgetHighlight
              icon={Car}
              text="All vehicles are up to date"
              variant="success"
            />
          )}
        </motion.div>
      )}
    </WidgetCard>
  );
}
