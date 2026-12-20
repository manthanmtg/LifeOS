"use client";

import { calendar, distance } from "@/lib/dashboard/period";
import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";

import { useState, useEffect } from "react";
import { Landmark, Clock, AlertTriangle } from "lucide-react";
import { motion } from "framer-motion";
import { useModuleSettings } from "@/hooks/useModuleSettings";
import WidgetCard from "@/components/dashboard/WidgetCard";
import {
  WidgetStat,
  WidgetHighlight,
} from "@/components/dashboard/widget-primitives";
import { formatNumber, type NumberFormat } from "@/lib/formatters";

interface EmiSettings {
  defaultCurrency: string;
  numberFormat: NumberFormat;
  roundingDecimals: number;
  [key: string]: unknown;
}

interface EmiSummary {
  activeCount: number;
  outstandingByCurrency: Array<{ currency: string; amount: number }>;
  nearest: { title: string; due: string } | null;
}

const CURR_SYM: Record<string, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  INR: "₹",
  JPY: "¥",
  AUD: "A$",
  CAD: "C$",
  CHF: "CHF",
  CNY: "¥",
  BRL: "R$",
};

export default function EMITrackerWidget() {
  const { settings } = useModuleSettings<EmiSettings>("emi-tracker", {
    defaultCurrency: "INR",
    numberFormat: "indian",
    roundingDecimals: 2,
  });

  const [summary, setSummary] = useState<EmiSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [nowMs] = useState(() => Date.now());

  useEffect(() => {
    const ac = new AbortController();
    const dec = settings.roundingDecimals ?? 2;
    const cur = settings.defaultCurrency || "INR";
    fetchWidgetSummary(
      `/api/widgets/summary?module_type=emi_loan&decimals=${dec}&currency=${cur}`,
      { signal: ac.signal },
    )
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Summary request failed: ${response.status}`);
        }
        return response.json();
      })
      .then((d) => {
        if (ac.signal.aborted) return;
        setSummary(d.data ?? null);
        setHasError(false);
      })
      .catch((error: unknown) => {
        if (
          ac.signal.aborted ||
          (error instanceof Error && error.name === "AbortError")
        ) {
          return;
        }
        setHasError(true);
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });

    return () => ac.abort();
  }, [settings.roundingDecimals, settings.defaultCurrency]);

  const primary = summary?.outstandingByCurrency?.[0];
  const sym = primary
    ? CURR_SYM[primary.currency] || primary.currency
    : CURR_SYM[settings.defaultCurrency] || settings.defaultCurrency;
  const amount = primary ? primary.amount : 0;

  const rawNearestDays = summary?.nearest
    ? distance(
        calendar(Intl.DateTimeFormat().resolvedOptions().timeZone)(
          new Date(nowMs),
        ),
        summary.nearest.due.slice(0, 10),
      )
    : null;
  const nearestDays =
    rawNearestDays !== null && Number.isFinite(rawNearestDays)
      ? rawNearestDays
      : null;

  const daysLabel = (() => {
    if (nearestDays === null) return "";
    if (nearestDays < 0) return `${Math.abs(nearestDays)}d overdue`;
    if (nearestDays === 0) return "today";
    if (nearestDays === 1) return "tomorrow";
    return `in ${nearestDays}d`;
  })();

  return (
    <WidgetCard
      title="EMI Tracker"
      icon={Landmark}
      loading={loading}
      href="/admin/emi-tracker"
    >
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: "easeOut" }}
        className="space-y-3"
      >
        {hasError || !summary ? (
          <>
            <WidgetStat value="—" label="loans summary unavailable" />
            <WidgetHighlight
              icon={AlertTriangle}
              text="Unable to load loans summary"
              subtext="Open EMI Tracker to retry"
              variant="warning"
            />
          </>
        ) : (
          <>
            <WidgetStat
              value={`${sym}${formatNumber(amount, settings.numberFormat)}`}
              label={
                summary.activeCount > 0
                  ? `balance left · ${summary.activeCount} active`
                  : "balance left"
              }
            />
            {summary.nearest ? (
              <WidgetHighlight
                icon={
                  nearestDays !== null && nearestDays < 0
                    ? AlertTriangle
                    : Clock
                }
                text={summary.nearest.title}
                subtext={daysLabel}
                variant={
                  nearestDays !== null && nearestDays < 0
                    ? "danger"
                    : nearestDays !== null && nearestDays <= 3
                      ? "warning"
                      : "default"
                }
              />
            ) : (
              <WidgetHighlight
                icon={Landmark}
                text="No active loans"
                subtext="Add a loan or EMI to track"
                variant="accent"
              />
            )}
          </>
        )}
      </motion.div>
    </WidgetCard>
  );
}
