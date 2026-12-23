"use client";

import { CalendarClock, WalletCards } from "lucide-react";
import BalancePanel from "./BalancePanel";
import { cn } from "@/lib/utils";
import { CURR_SYM, formatMoney } from "../lib/emi-utils";
import type { PortfolioViewModel } from "../lib/emi-view-model";
import { financialValueClass, loanDate } from "./financial-value";

interface PortfolioHeroProps {
  model: PortfolioViewModel;
  defaultCurrency: string;
  decimals: number;
  numberFormat: "western" | "indian";
}

function PrincipalDial({ percent }: { percent: number }) {
  return (
    <div
      role="progressbar"
      aria-label="Portfolio principal paid"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
      className="relative grid aspect-square w-[30%] max-w-40 shrink-0 place-items-center"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 120 120"
        className="absolute inset-0 -rotate-90 fill-none"
      >
        <circle
          cx="60"
          cy="60"
          r="57"
          pathLength="100"
          stroke="currentColor"
          strokeOpacity=".42"
          strokeWidth="3"
          strokeDasharray=".25 1.75"
        />
        <circle
          cx="60"
          cy="60"
          r="48"
          fill="var(--ink-panel)"
          fillOpacity=".52"
          stroke="currentColor"
          strokeOpacity=".15"
          strokeWidth="8"
        />
        {percent > 0 && (
          <circle
            cx="60"
            cy="60"
            r="48"
            pathLength="100"
            stroke="var(--ink-chart)"
            strokeLinecap="round"
            strokeDasharray={`${percent} 100`}
            strokeWidth="8"
          />
        )}
      </svg>
      <div className="relative text-center">
        <p className="text-lg font-bold leading-tight tracking-tight @[25rem]:text-3xl">
          {Math.round(percent)}%
        </p>
        <p className="text-xs font-medium opacity-85">Repaid</p>
      </div>
    </div>
  );
}

export default function PortfolioHero({
  model,
  defaultCurrency,
  decimals,
  numberFormat,
}: PortfolioHeroProps) {
  const { currencies, nearestDue } = model;
  const mixed = currencies.length > 1;
  const primary = currencies[0];
  const money = (
    amount: number,
    currency = primary?.currency ?? defaultCurrency,
  ) =>
    formatMoney(
      amount,
      CURR_SYM[currency] || `${currency} `,
      decimals,
      numberFormat,
    );
  const total = mixed
    ? `${currencies.length} currencies tracked`
    : money(primary?.outstanding ?? 0);
  const progress =
    primary?.originalPrincipal > 0
      ? Math.min(
          100,
          Math.max(
            0,
            (primary.principalPaid / primary.originalPrincipal) * 100,
          ),
        )
      : 0;
  const nextAmount = nearestDue
    ? money(nearestDue.amount, nearestDue.currency)
    : "None due";
  const monthly = money(primary?.monthlyCommitment ?? 0);

  return (
    <section
      aria-label="Loan portfolio"
      className="grid min-w-0 gap-4 @min-[48rem]:grid-cols-[1.35fr_1fr]"
    >
      <BalancePanel>
        <div className="flex items-center justify-between gap-2 p-5 @[28rem]:gap-5 @[28rem]:px-8 @[28rem]:py-7">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium opacity-85">Total outstanding</p>
            <h2
              data-financial-value="portfolio-total"
              aria-label={mixed ? total : `Total outstanding ${total}`}
              className={cn(
                financialValueClass(total, "hero"),
                "mt-1 text-inherit",
                mixed && "whitespace-normal",
              )}
            >
              {total}
            </h2>
            {mixed ? (
              <dl className="mt-4 space-y-2">
                {currencies.map(({ currency, outstanding }) => (
                  <div
                    key={currency}
                    className="flex flex-wrap items-center justify-between gap-1 border-t border-current/15 pt-2"
                  >
                    <dt className="text-sm font-medium">{currency}</dt>
                    <dd
                      data-financial-value={`portfolio-${currency}-outstanding`}
                      className="whitespace-nowrap text-lg font-semibold"
                    >
                      {money(outstanding, currency)}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : primary ? (
              <dl className="mt-6 flex flex-wrap gap-x-4 gap-y-2 @[30rem]:gap-x-9">
                <div>
                  <dt className="text-xs opacity-80 @[28rem]:text-sm">
                    Borrowed
                  </dt>
                  <dd className="mt-1 text-sm font-semibold @[28rem]:text-lg">
                    {money(primary.originalPrincipal)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs opacity-80 @[28rem]:text-sm">
                    Principal repaid
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-[var(--ink-chart)] @[28rem]:text-lg">
                    {money(primary.principalPaid)}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="mt-3 text-sm opacity-80">
                No outstanding payments on active loans
              </p>
            )}
          </div>
          {!mixed && primary && <PrincipalDial percent={progress} />}
        </div>
      </BalancePanel>

      <div className="surface @container grid divide-y divide-zinc-800 px-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-3 py-4 @[25rem]:gap-4">
          <span className="grid size-9 @[18rem]:size-11 shrink-0 place-items-center rounded-xl bg-[var(--series-third)]/15 text-[color-mix(in_srgb,var(--series-third)_66%,var(--zinc-100))]">
            <CalendarClock aria-hidden="true" className="size-5" />
          </span>
          <div className="flex-1">
            <p className="text-sm font-medium text-zinc-400">Next EMI</p>
            <p
              data-financial-value="portfolio-next-emi"
              className={financialValueClass(nextAmount)}
            >
              {nextAmount}
            </p>
          </div>
          {nearestDue && (
            <div className="ml-auto text-right @[18rem]:max-w-[43%]">
              <time
                dateTime={nearestDue.dueDate}
                className="text-sm font-semibold"
              >
                {loanDate(nearestDue.dueDate)}
              </time>
              <p className="mt-1 text-xs text-zinc-400 @[25rem]:text-sm">
                {nearestDue.loanTitle}
              </p>
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 py-4 @[25rem]:gap-4">
          <span className="grid size-9 @[18rem]:size-11 shrink-0 place-items-center rounded-xl bg-accent/10 text-[color-mix(in_srgb,var(--accent)_75%,var(--zinc-100))]">
            <WalletCards aria-hidden="true" className="size-5" />
          </span>
          <div className="flex-1">
            <p className="text-sm font-medium text-zinc-400">
              Monthly commitment
            </p>
            {mixed ? (
              currencies.map(({ currency, monthlyCommitment }) => (
                <p
                  key={currency}
                  className="mt-1 text-base font-semibold whitespace-nowrap"
                >
                  {currency} {money(monthlyCommitment, currency)}
                </p>
              ))
            ) : (
              <p
                data-financial-value="portfolio-monthly"
                className={financialValueClass(monthly)}
              >
                {monthly}
              </p>
            )}
          </div>
          <div className="ml-auto text-right text-xs text-zinc-400 @[25rem]:text-sm">
            <p>
              <strong className="text-zinc-200">{model.activeCount}</strong>{" "}
              active
            </p>
            <p className="mt-1">
              <strong className="text-zinc-200">{model.closedCount}</strong>{" "}
              closed
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
