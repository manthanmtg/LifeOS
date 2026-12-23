"use client";

import {
  ArrowRight,
  CalendarDays,
  Car,
  ChevronRight,
  GraduationCap,
  House,
  Landmark,
  UserRound,
  BriefcaseBusiness,
  Bike,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { CURR_SYM, formatMoney } from "../lib/emi-utils";
import type { EmiLoan, ScheduleRow } from "../types";
import { financialValueClass, loanDate } from "./financial-value";

interface LoanCardProps {
  loan: EmiLoan;
  outstanding: number;
  nextDue: ScheduleRow | null;
  progress: number;
  effectiveStatus: EmiLoan["payload"]["status"];
  isSelected: boolean;
  onClick: (id: string) => void;
  decimals: number;
  numberFormat: "western" | "indian";
  variant?: "portfolio" | "navigator";
}

function statusLabel(status: EmiLoan["payload"]["status"]) {
  if (status === "closed") return "Closed";
  if (status === "archived") return "Archived";
  return "Active";
}

function categoryStyle(category: string) {
  const name = category.toLowerCase();
  if (/home|housing|mortgage/.test(name))
    return { Icon: House, color: "var(--series-primary)" };
  if (/\b(car|auto|vehicle)\b/.test(name))
    return { Icon: Car, color: "var(--series-third)" };
  if (/bike|two.wheeler/.test(name))
    return { Icon: Bike, color: "var(--series-third)" };
  if (/education|student/.test(name))
    return { Icon: GraduationCap, color: "var(--series-fourth)" };
  if (/personal/.test(name))
    return { Icon: UserRound, color: "var(--series-secondary)" };
  if (/business/.test(name))
    return { Icon: BriefcaseBusiness, color: "var(--series-primary)" };
  return { Icon: Landmark, color: "var(--accent)" };
}

export default function LoanCard({
  loan,
  outstanding,
  nextDue,
  progress,
  effectiveStatus,
  isSelected,
  onClick,
  decimals,
  numberFormat,
  variant = "portfolio",
}: LoanCardProps) {
  const sym = CURR_SYM[loan.payload.currency] || `${loan.payload.currency} `;
  const pct = Math.round(progress * 100);
  const balance = formatMoney(outstanding, sym, decimals, numberFormat);
  const isNavigator = variant === "navigator";
  const active = effectiveStatus === "active";
  const { Icon, color } = categoryStyle(loan.payload.category);
  const due = active ? nextDue : null;
  const amount = formatMoney(
    due ? due.emi : loan.payload.principal,
    sym,
    decimals,
    numberFormat,
  );
  const date = due
    ? due.due_date
    : effectiveStatus === "closed" && loan.payload.closed_at;

  return (
    <button
      type="button"
      onClick={() => onClick(loan._id)}
      aria-current={isSelected ? "true" : undefined}
      style={{ "--loan-color": color } as React.CSSProperties}
      className={cn(
        "@container group flex w-full min-w-0 flex-col rounded-2xl border bg-[var(--surface)] text-left shadow-[var(--elevation)] transition-[box-shadow,border-color,translate] duration-200 hover:border-[var(--loan-color)]/60 hover:shadow-md motion-safe:hover:-translate-y-0.5 motion-reduce:transition-none",
        isNavigator ? "p-3" : "p-4 sm:p-6",
        isSelected
          ? "border-accent ring-1 ring-accent"
          : "border-[var(--hairline)]",
      )}
    >
      <div className="flex w-full items-start gap-3 @[17rem]:items-center">
        <span
          className={cn(
            "grid shrink-0 place-items-center rounded-xl bg-[var(--loan-color)]/12 text-[color-mix(in_srgb,var(--loan-color)_80%,var(--zinc-100))]",
            isNavigator ? "size-9" : "size-12",
          )}
        >
          <Icon
            aria-hidden="true"
            className={isNavigator ? "size-5" : "size-6"}
          />
        </span>
        <div className="min-w-0 flex-1">
          <h3
            className={cn(
              "font-bold leading-tight tracking-tight",
              isNavigator ? "text-sm" : "text-base @[22rem]:text-lg",
            )}
          >
            {loan.payload.title}
          </h3>
          <p className="mt-1 text-[13px] text-zinc-400">
            {loan.payload.lender_name ? `${loan.payload.lender_name} · ` : ""}
            {loan.payload.category}
          </p>
        </div>
        {isNavigator ? (
          <ChevronRight
            className="size-4 shrink-0 text-zinc-400"
            aria-hidden="true"
          />
        ) : (
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold",
              active
                ? "bg-[var(--series-secondary)]/12 text-[color-mix(in_srgb,var(--series-secondary)_50%,var(--zinc-50))]"
                : "bg-zinc-800/60 text-zinc-300",
            )}
          >
            <span
              className={cn(
                "size-1.5 rounded-full",
                active ? "bg-[var(--series-secondary)]" : "bg-zinc-500",
              )}
            />
            {statusLabel(effectiveStatus)}
          </span>
        )}
      </div>
      <div
        className={cn(
          "flex w-full flex-1 flex-wrap items-end justify-between gap-2",
          isNavigator ? "mt-3" : "mt-6",
        )}
      >
        <div>
          <p className="text-[13px] font-medium text-zinc-400">Balance left</p>
          <p
            data-financial-value={`loan-card-${loan._id}-balance`}
            className={cn(
              "mt-1",
              financialValueClass(balance),
              isNavigator && "text-base",
            )}
          >
            {balance}
          </p>
        </div>
        {!isNavigator && (
          <div className="text-right">
            <p className="text-[13px] font-medium text-zinc-400">
              {due ? "Next EMI" : "Borrowed"}
            </p>
            <p className={cn("mt-1", financialValueClass(amount))}>{amount}</p>
          </div>
        )}
        {isNavigator && (
          <span className="text-xs font-semibold text-zinc-400">
            {active ? `${pct}% repaid` : statusLabel(effectiveStatus)}
          </span>
        )}
      </div>
      <div className={cn("w-full", isNavigator ? "mt-2" : "mt-5")}>
        {!isNavigator && (
          <div className="mb-2 flex justify-between gap-2 text-[13px] font-medium text-zinc-400">
            Principal repaid{" "}
            <span className="font-semibold text-zinc-200">{pct}%</span>
          </div>
        )}
        <div
          className={cn(
            "overflow-hidden rounded-full bg-zinc-800/65",
            isNavigator ? "h-1" : "h-2",
          )}
          role="progressbar"
          aria-label={`${loan.payload.title} principal paid`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
        >
          <div
            className="h-full rounded-full bg-[var(--loan-color)]"
            style={{ width: `${progress * 100}%` }}
          />
        </div>
      </div>
      {!isNavigator && (
        <div className="mt-5 flex w-full flex-wrap items-center justify-between gap-2 border-t border-[var(--hairline)] pt-4 text-[13px]">
          <span className="flex items-center gap-2 text-zinc-400">
            <CalendarDays aria-hidden="true" className="size-4" />
            {date ? (
              <time dateTime={date}>
                {due ? "Due" : "Closed"} {loanDate(date)}
              </time>
            ) : (
              "No upcoming EMI"
            )}
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-200 group-hover:text-[color-mix(in_srgb,var(--loan-color)_65%,var(--zinc-50))]">
            View loan{" "}
            <ArrowRight
              aria-hidden="true"
              className="size-4 motion-safe:transition-transform motion-safe:group-hover:translate-x-1"
            />
          </span>
        </div>
      )}
    </button>
  );
}
