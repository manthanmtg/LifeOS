"use client";

import { Plus, Trash2, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ThemeDashboardProps } from "../registry";
import {
  currencySymbol,
  formatExpenseAmount,
  formatNumber,
} from "../../lib/format";
import { periodLabel } from "../../lib/stats";
import { resolveTimeZone } from "../../lib/timezone";
import MonthNavigator from "../../components/MonthNavigator";
import QuickAddBar from "../../components/QuickAddBar";
import RecurringDueStrip from "../../components/RecurringDueStrip";

/**
 * "Editorial Ledger" theme — dense, typographic, data-first. Thin rules
 * instead of boxes, table-first rows. An accountant's book.
 */
export default function LedgerDashboard({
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
  const timeZone = resolveTimeZone(settings);

  const rows = entries
    .slice()
    .sort(
      (a, b) =>
        new Date(b.payload.date).getTime() - new Date(a.payload.date).getTime(),
    )
    .slice(0, 14);

  const rule = "border-b border-zinc-800";
  const label = "text-xs uppercase tracking-[0.25em] text-zinc-600 font-bold";

  return (
    <div className="space-y-5">
      {/* Masthead */}
      <div
        className={cn(
          "flex flex-wrap items-end justify-between gap-3",
          "pb-4",
          rule,
        )}
      >
        <div>
          <p className={label}>{periodLabel(period)}</p>
          <p className="text-3xl font-black tracking-tight text-zinc-50 tabular-nums">
            {sym}
            {fmt(stats.expense)}
          </p>
        </div>
        <MonthNavigator
          period={period}
          onChange={onPeriodChange}
          onRefresh={onRefresh}
          refreshing={loading}
          variant="inline"
        />
      </div>

      {/* Stat strip */}
      {trackIncome && (
        <div
          className={cn("grid grid-cols-2 divide-x divide-zinc-800 pb-4", rule)}
        >
          {[
            {
              name: "Income",
              value: `+${sym}${fmt(stats.income)}`,
              tone: "text-success",
            },
            {
              name: "Net",
              value: `${stats.net >= 0 ? "+" : "−"}${sym}${fmt(Math.abs(stats.net))}`,
              tone: stats.net >= 0 ? "text-success" : "text-danger",
            },
          ].map((col) => (
            <div
              key={col.name}
              className="first:pr-4 px-4 first:pl-0 last:pr-0"
            >
              <p className={label}>{col.name}</p>
              <p
                className={cn(
                  "text-lg font-black tabular-nums tracking-tight",
                  col.tone,
                )}
              >
                {col.value}
              </p>
            </div>
          ))}
        </div>
      )}

      <QuickAddBar
        settings={settings}
        onQuickAdd={onQuickAdd}
        onOpenForm={() => onEdit("")}
      />

      {/* Budget hairlines */}
      {trackBudgets && (settings.monthlyBudget > 0 || budgets.length > 0) && (
        <div className={cn("pb-4", rule)}>
          {settings.monthlyBudget > 0 && (
            <div className="mb-3">
              <div className="flex justify-between text-xs">
                <span className="font-bold text-zinc-300">Total budget</span>
                <span className="text-zinc-500 tabular-nums">
                  {sym}
                  {fmt(stats.expense)} / {sym}
                  {fmt(settings.monthlyBudget)}
                </span>
              </div>
              <div className="h-px bg-zinc-800 my-1.5">
                <div
                  className={cn(
                    "h-px",
                    stats.budgetUsage > 100
                      ? "bg-danger"
                      : stats.budgetUsage > 85
                        ? "bg-warning"
                        : "bg-zinc-300",
                  )}
                  style={{ width: `${Math.min(stats.budgetUsage, 100)}%` }}
                />
              </div>
            </div>
          )}
          {budgets.map((b) => (
            <div key={b.name} className="mb-2.5 last:mb-0">
              <div className="flex justify-between text-xs">
                <span className="font-bold text-zinc-300">{b.name}</span>
                <span className="text-zinc-500 tabular-nums">
                  {sym}
                  {fmt(b.spent)} / {sym}
                  {fmt(b.budget)}
                </span>
              </div>
              <div className="h-px bg-zinc-800 my-1.5">
                <div
                  className={cn(
                    "h-px",
                    b.status === "over"
                      ? "bg-danger"
                      : b.status === "near"
                        ? "bg-warning"
                        : "bg-zinc-300",
                  )}
                  style={{ width: `${Math.min(b.pct, 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Ledger table */}
      <div>
        <div
          className={cn(
            "hidden grid-cols-[64px_minmax(0,1fr)_110px] gap-3 pb-2 lg:grid",
            rule,
          )}
        >
          <span className={label}>Date</span>
          <span className={label}>Description</span>
          <span className={cn(label, "text-right")}>Amount</span>
        </div>

        {loading && entries.length === 0 ? (
          <div className="py-10 flex items-center justify-center gap-2 text-zinc-600">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span className={label}>Posting entries…</span>
          </div>
        ) : rows.length === 0 ? (
          <p className={cn("py-10 text-center", label)}>
            No entries for this period
          </p>
        ) : (
          <ul className="divide-y divide-zinc-800/50">
            {rows.map((e) => {
              const isIncome = (e.payload.type || "expense") === "income";
              return (
                <li
                  key={e._id}
                  className="group grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 py-2 text-sm transition-colors hover:bg-zinc-900/40 lg:grid-cols-[64px_minmax(0,1fr)_110px] lg:gap-3"
                >
                  <span className="text-xs tabular-nums text-zinc-400 max-lg:order-3 lg:pt-0.5 lg:text-zinc-600">
                    {new Date(e.payload.date).toLocaleDateString(undefined, {
                      timeZone,
                      month: "short",
                      day: "numeric",
                    })}
                  </span>
                  <button
                    type="button"
                    onClick={() => onEdit(e._id)}
                    className="min-w-0 text-left focus:outline-none focus-visible:underline max-lg:min-h-11"
                  >
                    <span className="font-bold text-zinc-200 group-hover:text-zinc-50 truncate block">
                      {e.payload.description}
                    </span>
                    <span className="block truncate text-xs text-zinc-400 lg:whitespace-normal lg:uppercase lg:tracking-widest lg:text-zinc-600">
                      {e.payload.category}
                      {e.payload.subcategory
                        ? ` › ${e.payload.subcategory}`
                        : ""}
                      {e.payload.merchant ? ` · ${e.payload.merchant}` : ""}
                    </span>
                  </button>
                  <span className="flex min-w-0 items-center justify-end gap-1 lg:gap-2">
                    <span
                      className={cn(
                        "font-black tabular-nums tracking-tight",
                        isIncome ? "text-success" : "text-zinc-50",
                      )}
                    >
                      {isIncome ? "+" : ""}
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
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Accounts + recurring as columns */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
        <div>
          <p className={cn(label, "mb-2")}>Accounts · net monthly</p>
          {wallets.length === 0 ? (
            <p className={label}>No activity</p>
          ) : (
            <ul className="divide-y divide-zinc-800/50">
              {wallets.map((w) => (
                <li
                  key={w.name}
                  className="flex justify-between py-1.5 text-xs"
                >
                  <span className="font-bold text-zinc-400">{w.name}</span>
                  <span
                    className={cn(
                      "font-black tabular-nums",
                      w.total >= 0 ? "text-success" : "text-zinc-50",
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
        <RecurringDueStrip recurring={recurring} sweep={sweep} compact />
      </div>

      {/* Footer action */}
      <button
        type="button"
        onClick={() => onEdit("")}
        className={cn(
          "w-full py-3 border border-zinc-800 rounded-xl text-xs font-black uppercase tracking-[0.3em] text-zinc-500 hover:text-zinc-50 hover:border-zinc-600 transition-colors flex items-center justify-center gap-2",
        )}
      >
        <Plus className="w-3.5 h-3.5" aria-hidden="true" /> New entry
      </button>
    </div>
  );
}
