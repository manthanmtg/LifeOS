"use client";

import { motion } from "framer-motion";
import { Trash2, Zap, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ThemeDashboardProps } from "../registry";
import {
  currencySymbol,
  formatExpenseAmount,
  formatNumber,
} from "../../lib/format";
import { periodLabel } from "../../lib/stats";
import MonthNavigator from "../../components/MonthNavigator";
import QuickAddBar from "../../components/QuickAddBar";
import RecurringDueStrip from "../../components/RecurringDueStrip";

/** Tiny inline sparkline (pure SVG, no deps). */
function Sparkline({ data, color }: { data: number[]; color: string }) {
  if (data.length < 2) return null;
  const max = Math.max(...data, 1);
  const min = Math.min(...data, 0);
  const range = max - min || 1;
  const points = data
    .map(
      (v, i) =>
        `${(i / (data.length - 1)) * 90},${26 - ((v - min) / range) * 26}`,
    )
    .join(" ");
  return (
    <svg width="90" height="30" viewBox="0 0 90 30" aria-hidden="true">
      <polyline points={points} fill="none" stroke={color} strokeWidth="2" />
    </svg>
  );
}

/**
 * "Ops Command Center" theme — dense bento grid, tabular numbers,
 * sparklines. A trading terminal for your money.
 */
export default function OpsDashboard({
  loading,
  period,
  onPeriodChange,
  settings,
  stats,
  wallets,
  budgets,
  entries,
  recurring,
  sweep,
  onQuickAdd,
  onEdit,
  onDelete,
  onRefresh,
}: ThemeDashboardProps) {
  const sym = currencySymbol(settings.defaultCurrency);
  const fmt = (n: number) => formatNumber(n, settings.numberFormat);
  const trackIncome = settings.trackIncome !== false;
  const trackBudgets = settings.trackBudgets !== false;

  const rows = entries
    .slice()
    .sort(
      (a, b) =>
        new Date(b.payload.date).getTime() - new Date(a.payload.date).getTime(),
    )
    .slice(0, 10);

  const panel = "rounded-xl border border-zinc-800 bg-zinc-900";
  const label = "text-xs uppercase tracking-[0.18em] text-zinc-500 font-black";

  return (
    <div className="space-y-3">
      {/* Command bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={cn(label, "text-zinc-400")}>{periodLabel(period)}</p>
        <MonthNavigator
          period={period}
          onChange={onPeriodChange}
          onRefresh={onRefresh}
          refreshing={loading}
          variant="inline"
        />
      </div>

      <QuickAddBar
        settings={settings}
        onQuickAdd={onQuickAdd}
        onOpenForm={() => onEdit("")}
      />

      {/* Row 1: burn rate + budget */}
      <div
        className={cn(
          "grid grid-cols-1 gap-3",
          trackBudgets ? "md:grid-cols-3" : "md:grid-cols-1",
        )}
      >
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className={cn(
            panel,
            trackBudgets ? "md:col-span-2 p-4" : "p-4",
            "flex items-center justify-between gap-4",
          )}
        >
          <div>
            <p className={label}>Burn rate</p>
            <p className="text-2xl font-black tabular-nums text-zinc-50 tracking-tight">
              {stats.burnRate ? `${sym}${fmt(stats.burnRate)}` : "—"}
              <span className="text-xs text-zinc-600 font-black uppercase tracking-widest">
                {" "}
                /day
              </span>
            </p>
            <p className="text-xs font-bold text-zinc-600 uppercase tracking-widest mt-1">
              {stats.expenseTrend === 0
                ? "flat vs last month"
                : `${stats.expenseTrend > 0 ? "▲" : "▼"} ${Math.abs(stats.expenseTrend).toFixed(0)}% vs last month`}
            </p>
          </div>
          <Sparkline
            data={[
              stats.expense * 0.7,
              stats.expense * 0.85,
              stats.expense * 1.05,
              stats.expense,
            ]}
            color="var(--color-accent)"
          />
        </motion.div>

        {trackBudgets && (
          <div className={cn(panel, "p-4")}>
            <p className={label}>Budget</p>
            <p
              className={cn(
                "text-2xl font-black tabular-nums tracking-tight",
                stats.budgetUsage > 100
                  ? "text-danger"
                  : stats.budgetUsage > 85
                    ? "text-warning"
                    : "text-zinc-50",
              )}
            >
              {settings.monthlyBudget > 0
                ? `${stats.budgetUsage.toFixed(0)}%`
                : "—"}
            </p>
            {settings.monthlyBudget > 0 && (
              <div className="h-1 bg-zinc-800 rounded-full mt-2 overflow-hidden">
                <div
                  className={cn(
                    "h-full rounded-full",
                    stats.budgetUsage > 100
                      ? "bg-danger"
                      : stats.budgetUsage > 85
                        ? "bg-warning"
                        : "bg-accent",
                  )}
                  style={{ width: `${Math.min(stats.budgetUsage, 100)}%` }}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Row 2: income / net / recurring due */}
      <div
        className={cn(
          "grid gap-3",
          trackIncome ? "grid-cols-3" : "grid-cols-2",
        )}
      >
        {trackIncome && (
          <div className={cn(panel, "p-3")}>
            <p className={label}>Income</p>
            <p className="text-lg font-black tabular-nums text-success tracking-tight">
              +{sym}
              {fmt(stats.income)}
            </p>
          </div>
        )}
        {trackIncome && (
          <div className={cn(panel, "p-3")}>
            <p className={label}>Net</p>
            <p
              className={cn(
                "text-lg font-black tabular-nums tracking-tight",
                stats.net >= 0 ? "text-zinc-50" : "text-danger",
              )}
            >
              {stats.net >= 0 ? "+" : "−"}
              {sym}
              {fmt(Math.abs(stats.net))}
            </p>
          </div>
        )}
        <div className={cn(panel, "p-3")}>
          <p className={label}>Auto-post due</p>
          <p className="text-lg font-black tabular-nums text-accent tracking-tight">
            {recurring.filter((t) => t.auto_post).length}
          </p>
        </div>
      </div>

      {/* Row 3: category budgets */}
      {budgets.length > 0 && (
        <div className={cn(panel, "p-4")}>
          <p className={cn(label, "mb-3")}>Category budgets</p>
          <div className="space-y-2">
            {budgets.map((b) => (
              <div key={b.name} className="flex items-center gap-3">
                <span className="w-24 shrink-0 text-xs font-black uppercase tracking-widest text-zinc-500 truncate">
                  {b.name}
                </span>
                <div className="flex-1 h-1 bg-zinc-800 rounded-full overflow-hidden">
                  <div
                    className={cn(
                      "h-full rounded-full",
                      b.status === "over"
                        ? "bg-danger"
                        : b.status === "near"
                          ? "bg-warning"
                          : "bg-accent",
                    )}
                    style={{ width: `${Math.min(b.pct, 100)}%` }}
                  />
                </div>
                <span
                  className={cn(
                    "w-28 text-right text-xs font-black tabular-nums uppercase",
                    b.status === "over"
                      ? "text-danger"
                      : b.status === "near"
                        ? "text-warning"
                        : "text-zinc-500",
                  )}
                >
                  {sym}
                  {fmt(b.spent)}/{sym}
                  {fmt(b.budget)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Row 4: live feed + recurring */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className={cn(panel, "lg:col-span-2 p-4")}>
          <p className={cn(label, "mb-2")}>Transaction feed</p>
          {loading && entries.length === 0 ? (
            <div className="py-8 flex items-center justify-center gap-2 text-zinc-600">
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span className={label}>Streaming…</span>
            </div>
          ) : rows.length === 0 ? (
            <p className={cn(label, "py-8 text-center")}>
              No transactions this period
            </p>
          ) : (
            <ul className="divide-y divide-zinc-800/50">
              {rows.map((e) => {
                const isIncome = (e.payload.type || "expense") === "income";
                return (
                  <li
                    key={e._id}
                    className="group flex min-w-0 items-center justify-between gap-2 py-2 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => onEdit(e._id)}
                      className="flex min-w-0 items-center gap-2 text-left focus:outline-none focus-visible:underline max-lg:min-h-11"
                    >
                      <Zap
                        className={cn(
                          "w-3 h-3 shrink-0",
                          isIncome ? "text-success" : "text-accent",
                        )}
                        aria-hidden="true"
                      />
                      <span className="truncate font-bold text-zinc-300 group-hover:text-zinc-50">
                        {e.payload.description}
                      </span>
                      <span className="hidden shrink-0 uppercase tracking-widest text-zinc-600 lg:inline">
                        {e.payload.category}
                      </span>
                    </button>
                    <span className="flex items-center gap-2 shrink-0">
                      <span
                        className={cn(
                          "font-black tabular-nums",
                          isIncome ? "text-success" : "text-zinc-400",
                        )}
                      >
                        {isIncome ? "+" : "−"}
                        {formatExpenseAmount(
                          e.payload.amount,
                          e.payload.currency || "USD",
                          settings.numberFormat,
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDelete(e._id)}
                        aria-label={`Delete ${e.payload.description}`}
                        className="grid size-11 shrink-0 place-items-center rounded-lg text-zinc-400 transition-colors hover:text-danger focus-visible:opacity-100 lg:size-auto lg:p-1 lg:text-zinc-700 lg:opacity-0 lg:group-hover:opacity-100"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="space-y-3">
          <RecurringDueStrip recurring={recurring} sweep={sweep} compact />
          <div className={cn(panel, "p-4")}>
            <p className={cn(label, "mb-2")}>Accounts</p>
            {wallets.length === 0 ? (
              <p className={label}>Idle</p>
            ) : (
              <ul className="space-y-1.5">
                {wallets.map((w) => (
                  <li key={w.name} className="flex justify-between text-xs">
                    <span className="font-bold text-zinc-500">{w.name}</span>
                    <span
                      className={cn(
                        "font-black tabular-nums",
                        w.total >= 0 ? "text-success" : "text-zinc-400",
                      )}
                    >
                      {w.total >= 0 ? "+" : "−"}
                      {sym}
                      {fmt(Math.abs(w.total))}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
