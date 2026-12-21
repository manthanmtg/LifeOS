"use client";

import { useMemo } from "react";
import { CheckCircle2, Flame, Gift, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { type WishlistAggregateMetrics, formatWishlistMoney } from "../helpers";
import type { WishlistList, WishlistSettings } from "../types";

interface WishlistMetricsProps {
  metrics: WishlistAggregateMetrics;
  activeList: WishlistList | null;
  settings: WishlistSettings;
}

export default function WishlistMetrics({
  metrics,
  activeList,
  settings,
}: WishlistMetricsProps) {
  const primaryCurrency =
    activeList?.payload.currency ?? settings.defaultCurrency;
  const currencyEntries = Object.entries(metrics.totalsByCurrency).sort(
    (a, b) => b[1] - a[1],
  );
  const primaryTotal =
    metrics.totalsByCurrency[primaryCurrency] ?? currencyEntries[0]?.[1] ?? 0;
  const displayCurrency =
    metrics.totalsByCurrency[primaryCurrency] !== undefined
      ? primaryCurrency
      : (currencyEntries[0]?.[0] ?? primaryCurrency);

  const otherCurrencies = currencyEntries.filter(
    ([code]) => code !== displayCurrency,
  );

  const budgetInfo = useMemo(() => {
    if (!activeList || typeof activeList.payload.budget !== "number") {
      return null;
    }
    const currency = activeList.payload.currency || settings.defaultCurrency;
    const estimated = metrics.totalsByCurrency[currency] ?? 0;
    const remaining = activeList.payload.budget - estimated;
    return {
      budget: activeList.payload.budget,
      currency,
      remaining,
      overBudget: remaining < 0,
    };
  }, [activeList, metrics.totalsByCurrency, settings.defaultCurrency]);

  const cards = [
    {
      label: "Active Wishes",
      value: String(metrics.activeCount),
      subtext: `${metrics.highPriorityCount} high priority · ${metrics.purchasedCount} bought`,
      icon: Gift,
      tone: "text-accent bg-accent/10",
    },
    {
      label: "Estimated Cost",
      value: formatWishlistMoney(
        primaryTotal,
        displayCurrency,
        settings.numberFormat,
      ),
      subtext: budgetInfo
        ? budgetInfo.overBudget
          ? `${formatWishlistMoney(Math.abs(budgetInfo.remaining), budgetInfo.currency, settings.numberFormat)} over ${formatWishlistMoney(budgetInfo.budget, budgetInfo.currency, settings.numberFormat)} budget`
          : `${formatWishlistMoney(budgetInfo.remaining, budgetInfo.currency, settings.numberFormat)} left of ${formatWishlistMoney(budgetInfo.budget, budgetInfo.currency, settings.numberFormat)} budget`
        : otherCurrencies.length > 0
          ? `+ ${otherCurrencies
              .map(([code, amt]) =>
                formatWishlistMoney(amt, code, settings.numberFormat),
              )
              .join(", ")}`
          : metrics.dealTargetsCount > 0
            ? `${metrics.dealTargetsCount} at or below target`
            : "Active priced wishes",
      icon: Wallet,
      tone: budgetInfo?.overBudget
        ? "text-danger bg-danger/10"
        : "text-zinc-300 bg-zinc-800/70",
    },
    {
      label: "High Priority",
      value: String(metrics.highPriorityCount),
      subtext: "Must-have & high priority",
      icon: Flame,
      tone:
        metrics.highPriorityCount > 0
          ? "text-warning bg-warning/10"
          : "text-zinc-400 bg-zinc-800/70",
    },
    {
      label: "Purchased",
      value: String(metrics.purchasedCount),
      subtext:
        metrics.purchasedTotalsByCurrency[displayCurrency] !== undefined
          ? `${formatWishlistMoney(metrics.purchasedTotalsByCurrency[displayCurrency], displayCurrency, settings.numberFormat)} spent`
          : `${metrics.archivedCount} archived`,
      icon: CheckCircle2,
      tone:
        metrics.purchasedCount > 0
          ? "text-success bg-success/10"
          : "text-zinc-400 bg-zinc-800/70",
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
      {cards.map((card, index) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className={cn(
              "rounded-xl border border-zinc-800 bg-zinc-900/60 p-2.5 sm:p-4 flex items-start justify-between gap-3",
              index >= 2 && "max-sm:hidden",
            )}
          >
            <div className="min-w-0">
              <p className="text-xs font-medium sm:uppercase sm:tracking-wider text-zinc-400">
                {card.label}
              </p>
              <p className="mt-1 text-lg sm:text-2xl font-bold text-zinc-50 [overflow-wrap:anywhere]">
                {card.value}
              </p>
              <p
                className={cn(
                  "mt-1 text-xs text-zinc-400 [overflow-wrap:anywhere]",
                  (index === 0 ||
                    (!budgetInfo &&
                      !otherCurrencies.length &&
                      !metrics.dealTargetsCount)) &&
                    "max-sm:hidden",
                )}
              >
                {card.subtext}
              </p>
            </div>
            <div
              className={cn(
                "w-9 h-9 rounded-lg hidden sm:flex items-center justify-center shrink-0",
                card.tone,
              )}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
        );
      })}
    </div>
  );
}
