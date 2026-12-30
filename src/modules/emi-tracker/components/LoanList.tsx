"use client";

import { SkeletonBlock } from "@/components/ui/Skeletons";
import { cn } from "@/lib/utils";
import LoanCard from "./LoanCard";
import type { EmiLoan, ScheduleRow } from "../types";

interface LoanListProps {
  loanCards: Array<{
    loan: EmiLoan;
    outstanding: number;
    nextDue: ScheduleRow | null;
    progress: number;
    effectiveStatus: EmiLoan["payload"]["status"];
  }>;
  selectedId: string | null;
  onSelect: (id: string) => void;
  decimals: number;
  numberFormat: "western" | "indian";
  loading: boolean;
  variant?: "portfolio" | "navigator";
  emptyTitle?: string;
  emptyBody?: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
}

const PRESSABLE =
  "transition-all duration-200 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100";

export default function LoanList({
  loanCards,
  selectedId,
  onSelect,
  decimals,
  numberFormat,
  loading,
  variant = "portfolio",
  emptyTitle = "No matching loans",
  emptyBody = "Try another search or show all loans.",
  emptyActionLabel = "Clear filters",
  onEmptyAction,
}: LoanListProps) {
  if (loading) {
    const isNavigator = variant === "navigator";
    const skeletonCount = isNavigator ? 3 : 4;
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label="Loading loans"
        className={cn(
          "grid gap-4 motion-safe:animate-pulse",
          isNavigator ? "grid-cols-1" : "@min-[42rem]:grid-cols-2",
        )}
      >
        {Array.from({ length: skeletonCount }, (_, i) => (
          <div
            key={i}
            aria-hidden="true"
            className={cn(
              "flex w-full flex-col rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] shadow-[var(--elevation)]",
              isNavigator ? "p-3" : "p-4 sm:p-6",
            )}
          >
            <div className="flex w-full items-start gap-3">
              <SkeletonBlock
                className={cn(
                  "shrink-0 rounded-xl",
                  isNavigator ? "size-9" : "size-12",
                )}
              />
              <div className="flex-1 space-y-2 pt-0.5">
                <SkeletonBlock className="h-4 w-3/5" />
                <SkeletonBlock className="h-3 w-2/5" />
              </div>
              {!isNavigator && (
                <SkeletonBlock className="h-6 w-16 shrink-0 rounded-full" />
              )}
            </div>
            <div
              className={cn(
                "flex items-end justify-between gap-2",
                isNavigator ? "mt-3" : "mt-6",
              )}
            >
              <div className="space-y-1.5">
                <SkeletonBlock className="h-3 w-16" />
                <SkeletonBlock
                  className={isNavigator ? "h-5 w-24" : "h-6 w-28"}
                />
              </div>
              {!isNavigator ? (
                <div className="space-y-1.5">
                  <SkeletonBlock className="ml-auto h-3 w-14" />
                  <SkeletonBlock className="h-6 w-24" />
                </div>
              ) : (
                <SkeletonBlock className="h-3 w-16" />
              )}
            </div>
            <div className={isNavigator ? "mt-2" : "mt-5 space-y-2"}>
              {!isNavigator && (
                <div className="flex justify-between gap-2">
                  <SkeletonBlock className="h-3 w-24" />
                  <SkeletonBlock className="h-3 w-8" />
                </div>
              )}
              <SkeletonBlock
                className={cn(
                  "w-full rounded-full",
                  isNavigator ? "h-1" : "h-2",
                )}
              />
            </div>
            {!isNavigator && (
              <div className="mt-5 flex items-center justify-between gap-2 border-t border-[var(--hairline)] pt-4">
                <SkeletonBlock className="h-3 w-28" />
                <SkeletonBlock className="h-3 w-20" />
              </div>
            )}
          </div>
        ))}
      </div>
    );
  }

  if (loanCards.length === 0) {
    return (
      <div className="surface p-8 text-center">
        <h3 className="text-lg font-bold text-zinc-100">{emptyTitle}</h3>
        <p className="mx-auto mt-2 max-w-xs text-sm text-zinc-400">
          {emptyBody}
        </p>
        {onEmptyAction && (
          <button
            type="button"
            onClick={onEmptyAction}
            className={cn(
              "mt-5 min-h-[44px] rounded-xl bg-zinc-50 px-5 py-2 text-sm font-semibold text-zinc-950 hover:bg-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70",
              PRESSABLE,
            )}
          >
            {emptyActionLabel}
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "grid gap-4",
        variant === "portfolio" ? "@min-[42rem]:grid-cols-2" : "grid-cols-1",
      )}
    >
      {loanCards.map(
        ({ loan, outstanding, nextDue, progress, effectiveStatus }) => (
          <LoanCard
            key={loan._id}
            loan={loan}
            outstanding={outstanding}
            nextDue={nextDue}
            progress={progress}
            effectiveStatus={effectiveStatus}
            isSelected={selectedId === loan._id}
            onClick={onSelect}
            decimals={decimals}
            numberFormat={numberFormat}
            variant={variant}
          />
        ),
      )}
    </div>
  );
}
