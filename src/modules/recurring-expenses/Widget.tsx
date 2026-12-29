"use client";

import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";

import { useState, useEffect } from "react";
import { AlertTriangle, Sparkles, Timer } from "lucide-react";
import { motion } from "framer-motion";
import { useModuleSettings } from "@/hooks/useModuleSettings";
import WidgetCard from "@/components/dashboard/WidgetCard";
import {
  WidgetStat,
  WidgetHighlight,
} from "@/components/dashboard/widget-primitives";
import { formatNumber } from "@/lib/formatters";
import {
  RECURRING_EXPENSE_SETTINGS_DEFAULTS,
  getRecurringCurrencySymbol,
} from "./config";
import { recurringExpenseCurrencyCache } from "./settings-cache";
import type { RecurringExpenseSettings } from "./types";

interface RecurringSummary {
  activeCount: number;
  totalBurn: number | null;
  monthly?: { currency: string; amount: number }[];
  overdueCount: number;
  dueSoonCount: number;
  nextRenewal: { name: string; next_renewal_date: string } | null;
  daysUntilNext: number | null;
}

export default function RecurringExpensesWidget() {
  const { settings } = useModuleSettings<RecurringExpenseSettings>(
    "recurringExpenseSettings",
    RECURRING_EXPENSE_SETTINGS_DEFAULTS,
    recurringExpenseCurrencyCache,
  );

  const [summary, setSummary] = useState<RecurringSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const sym = getRecurringCurrencySymbol(settings.defaultCurrency);
  const format = settings.numberFormat || "western";

  useEffect(() => {
    const ac = new AbortController();
    fetchWidgetSummary("/api/widgets/summary?module_type=recurring_expense", {
      signal: ac.signal,
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`summary request failed: ${response.status}`);
        }
        return response.json();
      })
      .then((d) => {
        setSummary(d.data || null);
        setSummaryError(null);
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === "AbortError") {
          return;
        }
        setSummary(null);
        setSummaryError(
          error instanceof Error ? error.message : "Unable to load summary",
        );
      })
      .finally(() => setLoading(false));
    return () => ac.abort();
  }, []);

  const daysLabel = (() => {
    if (!summary?.nextRenewal || summary.daysUntilNext === null) return "";
    if (summary.daysUntilNext < 0) return "overdue";
    if (summary.daysUntilNext === 0) return "today";
    if (summary.daysUntilNext === 1) return "tomorrow";
    return `in ${summary.daysUntilNext}d`;
  })();
  const totalBurn = summary?.totalBurn ?? 0;
  const overdueCount = summary?.overdueCount ?? 0;
  const dueSoonCount = summary?.dueSoonCount ?? 0;
  const summaryLabel = summary?.activeCount
    ? `${summary.activeCount} active`
    : "no active subscriptions";

  const detail = summaryError
    ? {
        icon: AlertTriangle,
        text: "Summary unavailable",
        subtext: "Open Recurring Expenses to retry",
        variant: "danger" as const,
      }
    : overdueCount > 0
      ? {
          icon: AlertTriangle,
          text: overdueCount + " overdue",
          subtext: summary?.nextRenewal
            ? "Next · " + summary.nextRenewal.name + " " + daysLabel
            : "Review past renewal dates",
          variant: "danger" as const,
        }
      : summary?.nextRenewal
        ? {
            icon: Timer,
            text: summary.nextRenewal.name,
            subtext:
              dueSoonCount > 1
                ? `${daysLabel} · ${dueSoonCount} due soon`
                : daysLabel,
            variant:
              summary.daysUntilNext !== null && summary.daysUntilNext < 3
                ? ("danger" as const)
                : ("default" as const),
          }
        : {
            icon: Timer,
            text: "No upcoming renewal reminders",
            subtext: `${summary?.activeCount ?? 0} active subscriptions`,
            variant: "default" as const,
          };

  return (
    <WidgetCard
      title="Recurring expenses"
      icon={Sparkles}
      loading={loading}
      href={
        overdueCount
          ? "/admin/recurring-expenses?status=overdue"
          : "/admin/recurring-expenses"
      }
    >
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: "easeOut" }}
        className="space-y-3"
      >
        <WidgetStat
          value={
            summaryError
              ? "—"
              : summary?.monthly?.length
                ? summary.monthly
                    .map(
                      (m) =>
                        getRecurringCurrencySymbol(m.currency) +
                        formatNumber(m.amount, format),
                    )
                    .join(" · ")
                : `${sym}${formatNumber(totalBurn, format)}`
          }
          label={`monthly · ${summaryLabel}`}
        />
        <WidgetHighlight
          icon={detail.icon}
          text={detail.text}
          subtext={detail.subtext}
          variant={detail.variant}
        />
      </motion.div>
    </WidgetCard>
  );
}
