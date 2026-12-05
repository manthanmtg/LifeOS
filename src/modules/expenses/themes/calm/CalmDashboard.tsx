"use client";

import { motion } from "framer-motion";
import { ArrowUpRight, Wallet, Repeat } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ThemeDashboardProps } from "../registry";
import { currencySymbol, formatNumber } from "../../lib/format";
import { periodLabel } from "../../lib/stats";
import MonthNavigator from "../../components/MonthNavigator";
import QuickAddBar from "../../components/QuickAddBar";
import RecurringDueStrip from "../../components/RecurringDueStrip";

/**
 * "Calm Cards" theme — soft rounded surfaces, one hero budget card,
 * generous spacing. Consumer-finance-app feel.
 */
export default function CalmDashboard({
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
  onRefresh,
}: ThemeDashboardProps) {
  const sym = currencySymbol(settings.defaultCurrency);
  const fmt = (n: number) => formatNumber(n, settings.numberFormat);

  const recent = entries
    .slice()
    .sort((a, b) => new Date(b.payload.date).getTime() - new Date(a.payload.date).getTime())
    .slice(0, 8);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.2em] text-zinc-500">
            {periodLabel(period)}
          </p>
          <h2 className="text-2xl font-black text-zinc-50 tracking-tight">
            {sym}
            {fmt(stats.expense)}
            <span className="text-sm font-bold text-zinc-500 ml-2">spent</span>
          </h2>
        </div>
        <MonthNavigator period={period} onChange={onPeriodChange} />
      </div>

      {/* Hero budget card */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-gradient-to-br from-zinc-900 to-zinc-950 border border-zinc-800 rounded-3xl p-6"
      >
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.2em] text-zinc-500 mb-1">
              Monthly budget
            </p>
            <p className="text-4xl font-black tracking-tighter text-zinc-50">
              {stats.budgetUsage > 0 ? `${stats.budgetUsage.toFixed(0)}%` : "—"}
            </p>
          </div>
          {settings.monthlyBudget > 0 && (
            <p className="text-xs font-bold text-zinc-500 text-right">
              {sym}
              {fmt(stats.expense)} of {sym}
              {fmt(settings.monthlyBudget)}
              <span className="block mt-0.5 text-zinc-600">
                {settings.monthlyBudget - stats.expense >= 0
                  ? `${sym}${fmt(settings.monthlyBudget - stats.expense)} left`
                  : `${sym}${fmt(Math.abs(settings.monthlyBudget - stats.expense))} over`}
              </span>
            </p>
          )}
        </div>
        {settings.monthlyBudget > 0 && (
          <div className="h-2.5 rounded-full bg-zinc-800 mt-4 overflow-hidden">
            <motion.div
              className={cn(
                "h-full rounded-full",
                stats.budgetUsage > 100 ? "bg-danger" : stats.budgetUsage > 85 ? "bg-warning" : "bg-accent",
              )}
              initial={{ width: 0 }}
              animate={{ width: `${Math.min(stats.budgetUsage, 100)}%` }}
              transition={{ duration: 0.8, ease: "easeOut" }}
            />
          </div>
        )}
      </motion.div>

      {/* Quick stats */}
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4">
          <p className="text-[10px] font-black uppercase tracking-widest text-zinc-500 mb-1">
            Income
          </p>
          <p className="text-xl font-black text-success tracking-tight">
            +{sym}
            {fmt(stats.income)}
          </p>
        </div>
        <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4">
          <p className="text-[10px] font-black uppercase tracking-widest text-zinc-500 mb-1">
            Net
          </p>
          <p
            className={cn(
              "text-xl font-black tracking-tight",
              stats.net >= 0 ? "text-zinc-50" : "text-danger",
            )}
          >
            {stats.net >= 0 ? "+" : "−"}
            {sym}
            {fmt(Math.abs(stats.net))}
          </p>
        </div>
      </div>

      {/* Quick add */}
      <QuickAddBar settings={settings} onQuickAdd={onQuickAdd} onOpenForm={() => onEdit("")} />

      {/* Category budgets */}
      {budgets.length > 0 && (
        <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4 space-y-3">
          <h4 className="text-xs font-black uppercase tracking-[0.2em] text-zinc-400">
            Category budgets
          </h4>
          {budgets.map((b) => (
            <div key={b.name}>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-bold text-zinc-300">{b.name}</span>
                <span
                  className={cn(
                    "font-black",
                    b.status === "over" ? "text-danger" : b.status === "near" ? "text-warning" : "text-zinc-500",
                  )}
                >
                  {sym}
                  {fmt(b.spent)} / {sym}
                  {fmt(b.budget)}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                <div
                  className={cn(
                    "h-full rounded-full",
                    b.status === "over" ? "bg-danger" : b.status === "near" ? "bg-warning" : "bg-accent",
                  )}
                  style={{ width: `${Math.min(b.pct, 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Recurring + wallets */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <RecurringDueStrip recurring={recurring} sweep={sweep} compact />
        <div className="bg-zinc-900/60 border border-zinc-800 rounded-2xl p-4">
          <h4 className="text-xs font-black uppercase tracking-[0.2em] text-zinc-400 mb-3 flex items-center gap-2">
            <Wallet className="w-3 h-3 text-accent" aria-hidden="true" /> Accounts
          </h4>
          {wallets.length === 0 ? (
            <p className="text-xs text-zinc-600 font-bold uppercase tracking-widest py-2">
              No activity this month
            </p>
          ) : (
            <div className="space-y-1.5">
              {wallets.map((w) => (
                <div
                  key={w.name}
                  className="flex items-center justify-between px-3 py-2 bg-zinc-950/40 border border-zinc-800/50 rounded-xl"
                >
                  <span className="text-xs font-bold text-zinc-400">{w.name}</span>
                  <span
                    className={cn(
                      "text-xs font-black",
                      w.total >= 0 ? "text-success" : "text-danger",
                    )}
                  >
                    {w.total >= 0 ? "+" : "−"}
                    {sym}
                    {fmt(Math.abs(w.total))}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent entries */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-800/60 flex items-center justify-between">
          <h4 className="text-xs font-black uppercase tracking-[0.2em] text-zinc-400 flex items-center gap-2">
            <Repeat className="w-3 h-3 text-zinc-600" aria-hidden="true" /> Recent entries
          </h4>
          <button
            type="button"
            onClick={onRefresh}
            className="text-[10px] font-black uppercase tracking-widest text-accent hover:text-accent-hover"
          >
            Refresh
          </button>
        </div>
        {loading && entries.length === 0 ? (
          <div className="p-8 text-center text-xs font-black uppercase tracking-widest text-zinc-600">
            Loading…
          </div>
        ) : recent.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-bold text-zinc-500">No entries this month</p>
            <p className="text-xs text-zinc-600 mt-1">
              Use quick add above, or browse a different month.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-zinc-800/40">
            {recent.map((e) => {
              const isIncome = (e.payload.type || "expense") === "income";
              return (
                <li key={e._id}>
                  <button
                    type="button"
                    onClick={() => onEdit(e._id)}
                    className="w-full text-left px-4 py-3 flex items-center justify-between gap-3 hover:bg-zinc-800/30 transition-colors group"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-zinc-100 group-hover:text-accent truncate">
                        {e.payload.description}
                      </p>
                      <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-600">
                        {new Date(e.payload.date).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                        })}{" "}
                        · {e.payload.category}
                        {e.payload.subcategory ? ` › ${e.payload.subcategory}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={cn(
                          "text-sm font-black",
                          isIncome ? "text-success" : "text-zinc-50",
                        )}
                      >
                        {isIncome ? "+" : ""}
                        {sym}
                        {fmt(e.payload.amount)}
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-zinc-700 group-hover:text-accent transition-colors" aria-hidden="true" />
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
