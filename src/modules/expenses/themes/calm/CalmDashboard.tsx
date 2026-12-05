"use client";

import { ArrowDownLeft, ArrowUpRight, ReceiptText, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import type { ThemeDashboardProps } from "../registry";
import { formatExpenseAmount } from "../../lib/format";
import { resolveTimeZone } from "../../lib/timezone";
import MonthNavigator from "../../components/MonthNavigator";
import QuickAddBar from "../../components/QuickAddBar";
import RecurringDueStrip from "../../components/RecurringDueStrip";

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
  const money = (amount: number, currency = settings.defaultCurrency) =>
    formatExpenseAmount(amount, currency, settings.numberFormat);
  const trackIncome = settings.trackIncome !== false;
  const trackBudgets = settings.trackBudgets !== false;
  const timeZone = resolveTimeZone(settings);
  const budget = trackBudgets ? settings.monthlyBudget : 0;
  const remaining = budget - stats.expense;
  const recent = entries
    .slice()
    .sort((a, b) => b.payload.date.localeCompare(a.payload.date))
    .slice(0, 8);
  const otherCurrencies = entries.some(
    ({ payload }) => (payload.currency || "USD") !== settings.defaultCurrency,
  );

  return (
    <div className="space-y-3 sm:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="sr-only font-serif text-3xl tracking-tight text-zinc-50 sm:not-sr-only">
          Monthly overview
        </h2>
        <MonthNavigator period={period} onChange={onPeriodChange} />
      </div>

      <div className="grid overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/50 lg:grid-cols-[1.4fr_1fr]">
        <section className="min-w-0 p-4 sm:p-8">
          <p className="flex items-center gap-2 text-sm font-medium text-zinc-300">
            <Wallet size={16} className="text-accent" aria-hidden="true" />{" "}
            Total spent
          </p>
          <p className="mt-1.5 break-words font-serif text-3xl sm:mt-3 sm:text-[clamp(2.1rem,5vw,4.5rem)] leading-none tracking-tight text-zinc-50">
            {money(stats.expense)}
          </p>
          {otherCurrencies && (
            <p className="mt-1 text-xs text-zinc-400">
              Totals in {settings.defaultCurrency}. All currencies in activity.
            </p>
          )}
          {trackIncome && (
            <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-zinc-800 pt-2.5 sm:mt-6 sm:pt-4">
              <div className="min-w-0">
                <dt className="flex items-center gap-1.5 text-sm text-zinc-400">
                  <ArrowDownLeft
                    size={15}
                    className="text-success"
                    aria-hidden="true"
                  />{" "}
                  Income
                </dt>
                <dd className="mt-1 break-words text-sm font-semibold tabular-nums sm:text-lg text-zinc-100">
                  {money(stats.income)}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="flex items-center gap-1.5 text-sm text-zinc-400">
                  <ArrowUpRight
                    size={15}
                    className="text-accent"
                    aria-hidden="true"
                  />{" "}
                  Net cash flow
                </dt>
                <dd
                  className={cn(
                    "mt-1 break-words text-sm font-semibold tabular-nums sm:text-lg",
                    stats.net < 0 ? "text-danger" : "text-zinc-100",
                  )}
                >
                  {stats.net < 0 ? "−" : ""}
                  {money(Math.abs(stats.net))}
                </dd>
              </div>
            </dl>
          )}
        </section>

        <section
          className={cn(
            "min-w-0 border-t border-zinc-800 px-4 py-3 sm:flex sm:flex-col sm:justify-center sm:p-8 lg:border-t-0 lg:border-l",
            budget <= 0 && "hidden",
          )}
        >
          {budget > 0 ? (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 sm:block">
                <h3 className="text-sm font-medium text-zinc-300">
                  Monthly budget
                </h3>
                <p
                  className={cn(
                    "break-words text-sm font-semibold tabular-nums sm:mt-2 sm:font-serif sm:text-3xl",
                    remaining < 0 ? "text-danger" : "text-zinc-50",
                  )}
                >
                  {money(Math.abs(remaining))} {remaining < 0 ? "over" : "left"}
                </p>
              </div>
              <div
                className="mt-2 h-1.5 overflow-hidden sm:mt-4 sm:h-2 rounded-full bg-zinc-800"
                role="progressbar"
                aria-label="Monthly budget used"
                aria-valuenow={Math.min(100, Math.round(stats.budgetUsage))}
                aria-valuetext={`${Math.round(stats.budgetUsage)}% used`}
              >
                <div
                  className={cn(
                    "h-full rounded-full",
                    remaining < 0 ? "bg-danger" : "bg-accent",
                  )}
                  style={{ width: `${Math.min(100, stats.budgetUsage)}%` }}
                />
              </div>
              <p className="mt-1.5 text-xs text-zinc-400 sm:mt-3 sm:text-sm">
                {money(stats.expense)} of {money(budget)} used
              </p>
            </>
          ) : (
            <p className="mt-1.5 text-xs text-zinc-400 sm:mt-3 sm:text-sm">
              Set a monthly budget in Settings to track what’s left.
            </p>
          )}
        </section>
      </div>

      <QuickAddBar
        settings={settings}
        onQuickAdd={onQuickAdd}
        onOpenForm={() => onEdit("")}
      />

      <div className="grid items-start gap-3 sm:gap-5 xl:grid-cols-[1.5fr_1fr]">
        <section className="min-w-0 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/40">
          <header className="flex items-center justify-between gap-3 border-b border-zinc-800 px-4 py-2 sm:px-5">
            <h3 className="flex items-center gap-2 font-medium text-zinc-100">
              <ReceiptText
                size={17}
                className="text-accent"
                aria-hidden="true"
              />{" "}
              Recent activity
            </h3>
            <button
              className="min-h-11 px-2 text-sm text-accent hover:underline"
              onClick={onRefresh}
              type="button"
            >
              Refresh
            </button>
          </header>
          {loading && recent.length === 0 ? (
            <div className="space-y-3 p-5">
              <SkeletonBlock className="h-10 w-full" />
              <SkeletonBlock className="h-10 w-full" />
            </div>
          ) : recent.length === 0 ? (
            <p className="p-6 text-sm text-zinc-400">
              No entries in this period.
            </p>
          ) : (
            <ul className="divide-y divide-zinc-800/70">
              {recent.map(({ _id, payload }) => {
                const income = payload.type === "income";
                return (
                  <li key={_id}>
                    <button
                      type="button"
                      onClick={() => onEdit(_id)}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-zinc-800/50 sm:px-5"
                    >
                      <span
                        className={cn(
                          "grid size-9 shrink-0 place-content-center rounded-xl",
                          income
                            ? "bg-success/10 text-success"
                            : "bg-zinc-800 text-zinc-400",
                        )}
                      >
                        {income ? (
                          <ArrowDownLeft size={17} aria-hidden="true" />
                        ) : (
                          <ArrowUpRight size={17} aria-hidden="true" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-zinc-100">
                          {payload.description}
                        </span>
                        <span className="block truncate text-xs text-zinc-400">
                          {payload.category} ·{" "}
                          {new Date(payload.date).toLocaleDateString(
                            undefined,
                            {
                              month: "short",
                              day: "numeric",
                              timeZone,
                            },
                          )}
                          {payload.recurring_source_id ? " · Scheduled" : ""}
                        </span>
                      </span>
                      <span
                        className={cn(
                          "max-w-[45%] break-words text-right text-sm font-semibold tabular-nums",
                          income ? "text-success" : "text-zinc-100",
                        )}
                      >
                        {income ? "+" : "−"}
                        {money(payload.amount, payload.currency || "USD")}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <div className="min-w-0 space-y-5">
          <RecurringDueStrip recurring={recurring} sweep={sweep} compact />
          {(budgets.length > 0 || wallets.length > 0) && (
            <section className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
              {budgets.length > 0 && (
                <>
                  <h3 className="font-medium text-zinc-100">
                    Category budgets
                  </h3>
                  {budgets.map((item) => (
                    <div key={item.name}>
                      <div className="mb-1 flex flex-wrap justify-between gap-x-3 text-sm text-zinc-300">
                        <span>{item.name}</span>
                        <span
                          className={
                            item.status === "over"
                              ? "text-danger"
                              : "text-zinc-400"
                          }
                        >
                          {money(item.spent)} / {money(item.budget)}
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
                        <div
                          className={cn(
                            "h-full rounded-full",
                            item.status === "over"
                              ? "bg-danger"
                              : item.status === "near"
                                ? "bg-warning"
                                : "bg-accent",
                          )}
                          style={{ width: `${Math.min(item.pct, 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </>
              )}
              {wallets.length > 0 && (
                <>
                  <h3 className="font-medium text-zinc-100">Net by account</h3>
                  <dl className="space-y-2 text-sm">
                    {wallets.map((wallet) => (
                      <div
                        key={wallet.name}
                        className="flex justify-between gap-3 text-zinc-400"
                      >
                        <dt>{wallet.name}</dt>
                        <dd className="text-zinc-200">
                          {wallet.total < 0 ? "−" : ""}
                          {money(Math.abs(wallet.total))}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
