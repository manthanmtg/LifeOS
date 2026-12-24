"use client";

import { fetchWidgetSummary } from "@/lib/fetch-widget-summary";

import { useState, useEffect, memo } from "react";
import { AlertTriangle, Banknote, Tag, Target } from "lucide-react";
import { motion } from "framer-motion";
import { useModuleSettings } from "@/hooks/useModuleSettings";
import WidgetCard from "@/components/dashboard/WidgetCard";
import {
  WidgetStat,
  WidgetHighlight,
} from "@/components/dashboard/widget-primitives";
import { formatCurrency, type NumberFormat } from "@/lib/formatters";
import { resolveTimeZone } from "./lib/timezone";
import { currencySymbol } from "./lib/format";

interface ExpenseSummary {
  totalThisMonth: number;
  trend: number | null;
  currencies?: { currency: string }[];
  topCategory: [string, number] | null;
}

interface ExpenseSettings {
  defaultCurrency: string;
  numberFormat: NumberFormat;
  monthlyBudget: number;
  trackBudgets?: boolean;
  monthStartDay?: number;
  timezone?: string;
  [key: string]: unknown;
}

export default memo(function ExpensesWidget() {
  const { settings } = useModuleSettings<ExpenseSettings>("expenseSettings", {
    defaultCurrency: "USD",
    numberFormat: "western",
    monthlyBudget: 0,
  });
  const [summary, setSummary] = useState<ExpenseSummary | null>(null);
  const [completedQuery, setCompletedQuery] = useState<string | null>(null);
  const [hasError, setHasError] = useState(false);
  const code = summary?.currencies?.[0]?.currency || settings.defaultCurrency;
  const sym = currencySymbol(code);
  const format = settings.numberFormat || "western";

  const query = new URLSearchParams({
    zone: resolveTimeZone({ timezone: settings.timezone || "" }),
    currency: settings.defaultCurrency,
    startDay: String(settings.monthStartDay || 1),
  }).toString();
  const loading = completedQuery !== query;
  useEffect(() => {
    const ac = new AbortController();
    fetchWidgetSummary("/api/widgets/summary?module_type=expense&" + query, {
      signal: ac.signal,
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Summary request failed: ${response.status}`);
        }
        return response.json();
      })
      .then((data) => {
        if (ac.signal.aborted) return;
        setSummary(data.data ?? null);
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
        if (!ac.signal.aborted) setCompletedQuery(query);
      });
    return () => ac.abort();
  }, [query]);

  const totalThisMonth = summary?.totalThisMonth ?? 0;
  const trend = summary?.trend;
  const topCategory = summary?.topCategory ?? null;
  const budget =
    settings.trackBudgets === false || code !== settings.defaultCurrency
      ? 0
      : settings.monthlyBudget || 0;
  const budgetPercent = budget > 0 ? (totalThisMonth / budget) * 100 : 0;
  const remaining = budget - totalThisMonth;
  const topCategoryLabel = topCategory
    ? `${topCategory[0]} (${sym}${formatCurrency(topCategory[1], "", format)})`
    : null;
  const trendLabel =
    trend == null
      ? "No comparable baseline"
      : trend === 0
        ? "Stable vs same dates last month"
        : `${Math.abs(trend).toFixed(0)}% ${
            trend > 0 ? "more" : "less"
          } than same dates last month`;
  const subtextBits = [
    trendLabel,
    budget > 0
      ? `${remaining >= 0 ? `${sym}${formatCurrency(remaining, "", format)} remaining` : `${sym}${formatCurrency(Math.abs(remaining), "", format)} over budget`}`
      : null,
    budget > 0 && topCategoryLabel ? `Top category: ${topCategoryLabel}` : null,
  ].filter(Boolean);
  const trendSubtext = subtextBits.join(" · ");

  return (
    <WidgetCard
      title="Expenses"
      icon={Banknote}
      loading={loading}
      href="/admin/expenses"
    >
      <motion.div
        className="space-y-3"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
      >
        {hasError ? (
          <>
            <WidgetStat value="—" label="expense summary unavailable" />
            <WidgetHighlight
              icon={AlertTriangle}
              text="Unable to load expense summary"
              subtext="Open Expenses to retry"
              variant="warning"
            />
          </>
        ) : (
          <>
            <WidgetStat
              value={`${sym}${formatCurrency(totalThisMonth, "", format)}`}
              label={
                (summary?.currencies?.length ?? 0) > 1
                  ? code + " spending · other currencies excluded"
                  : "spent this month"
              }
            />

            {budget > 0 ? (
              <WidgetHighlight
                icon={Target}
                text={`${budgetPercent.toFixed(0)}% of budget spent`}
                subtext={trendSubtext}
                variant={
                  budgetPercent > 90
                    ? "danger"
                    : budgetPercent > 70
                      ? "warning"
                      : "success"
                }
              />
            ) : topCategory ? (
              <WidgetHighlight
                icon={Tag}
                text={topCategoryLabel || topCategory[0]}
                subtext={trendSubtext}
                variant="accent"
              />
            ) : (
              <WidgetHighlight
                icon={Banknote}
                text="No expenses yet"
                subtext={trendSubtext}
                variant="default"
              />
            )}
          </>
        )}
      </motion.div>
    </WidgetCard>
  );
});
