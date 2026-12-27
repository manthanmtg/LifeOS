"use client";

import { useId } from "react";
import {
  ArrowDownLeft,
  CalendarDays,
  ChevronDown,
  CircleCheck,
  History,
  StickyNote,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import {
  formatAmount,
  outstanding,
  repaymentPercent,
  type LendingRecord,
} from "./model";

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function formatDate(date: string) {
  return dateFormatter.format(new Date(date));
}

function initials(name: string) {
  const words = name.trim().split(/\s+/);
  return (words.length > 1 ? [words[0], words[words.length - 1]] : words)
    .map((word) => Array.from(word)[0])
    .join("")
    .toUpperCase();
}

export default function LoanCard({
  record,
  borrower,
  onRepay,
  showBorrower = true,
  balance = outstanding(record.payload),
}: {
  record: LendingRecord;
  borrower?: string;
  onRepay?: () => void;
  showBorrower?: boolean;
  balance?: number;
}) {
  const headingId = useId();
  const loan = record.payload;
  const name = borrower ?? loan.borrower_name;
  const settled = balance === 0;
  const paid = loan.principal - balance;
  const percent = repaymentPercent(paid, loan.principal);
  const overdue =
    !settled &&
    loan.due_on &&
    loan.due_on < new Date().toLocaleDateString("sv-SE");
  const repayments = [...loan.repayments].sort((a, b) =>
    b.paid_on.localeCompare(a.paid_on),
  );
  const settledOn = settled ? repayments[0]?.paid_on : undefined;
  const date = (
    <time dateTime={loan.lent_on}>Lent {formatDate(loan.lent_on)}</time>
  );
  return (
    <article
      aria-labelledby={headingId}
      className="@container surface min-w-0 tabular-nums [overflow-wrap:anywhere]"
    >
      <div
        className={cn(
          "grid items-center gap-x-6 gap-y-5 p-4 @[25rem]:p-6",
          onRepay
            ? "@[50rem]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_11.75rem]"
            : "@[36rem]:grid-cols-2",
        )}
      >
        <div className="flex min-w-0 items-center gap-3">
          {showBorrower && (
            <span
              aria-hidden="true"
              className="grid size-12 shrink-0 place-items-center rounded-full bg-[var(--series-primary)]/12 text-lg font-bold text-[color-mix(in_srgb,var(--series-primary)_72%,var(--zinc-100))]"
            >
              {initials(name)}
            </span>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {showBorrower ? (
                <h3 id={headingId} className="text-lg font-bold tracking-tight">
                  {name}
                </h3>
              ) : (
                <h4 id={headingId} className="text-sm font-semibold">
                  {date}
                </h4>
              )}
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold",
                  settled
                    ? "bg-[var(--series-secondary)]/12 text-[color-mix(in_srgb,var(--series-secondary)_50%,var(--zinc-50))]"
                    : overdue
                      ? "bg-danger/10 text-[color-mix(in_srgb,var(--danger)_58%,var(--zinc-50))]"
                      : "bg-[var(--series-third)]/15 text-[color-mix(in_srgb,var(--series-third)_48%,var(--zinc-50))]",
                )}
              >
                {settled ? (
                  <CircleCheck className="size-3.5" aria-hidden="true" />
                ) : (
                  <span
                    className={cn(
                      "size-1.5 rounded-full",
                      overdue ? "bg-danger" : "bg-[var(--series-third)]",
                    )}
                  />
                )}
                {settled ? "Repaid in full" : overdue ? "Overdue" : "Open"}
              </span>
            </div>
            {(showBorrower || loan.due_on) && (
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-zinc-400">
                {showBorrower && date}
                {loan.due_on && (
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays aria-hidden="true" className="size-3.5" />
                    <time dateTime={loan.due_on}>
                      {settled ? "Original due date" : "Due"}{" "}
                      {formatDate(loan.due_on)}
                    </time>
                  </span>
                )}
              </p>
            )}
          </div>
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-[13px] font-medium text-zinc-400">Outstanding</p>
            <p className="text-xl font-bold tracking-tight">
              {formatAmount(balance)}
            </p>
          </div>
          <div
            className="my-2.5 h-2 overflow-hidden rounded-full bg-zinc-800/65"
            role="progressbar"
            aria-label={`Repaid by ${name}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            aria-valuetext={`${formatAmount(paid)} of ${formatAmount(loan.principal)} repaid`}
          >
            <div
              className="h-full rounded-full bg-[var(--series-secondary)] motion-safe:transition-[width]"
              style={{ width: `${percent}%` }}
            />
          </div>
          <div className="flex flex-wrap justify-between gap-1 text-[13px] text-zinc-400">
            <span>{formatAmount(loan.principal)} lent</span>
            <span>{formatAmount(paid)} repaid</span>
          </div>
        </div>
        {onRepay && settledOn && (
          <p className="flex flex-wrap items-center justify-between gap-1 text-[13px] text-zinc-400 @[50rem]:flex-col @[50rem]:justify-center">
            Settled on
            <time
              dateTime={settledOn}
              className="text-sm font-semibold text-zinc-200"
            >
              {formatDate(settledOn)}
            </time>
          </p>
        )}
        {onRepay && !settled && (
          <Button
            type="button"
            onClick={onRepay}
            variant="outline"
            className="h-11 gap-2 rounded-xl border-[var(--series-secondary)]/35 bg-[var(--series-secondary)]/10 text-sm font-semibold normal-case tracking-normal text-[color-mix(in_srgb,var(--series-secondary)_42%,var(--zinc-50))] hover:bg-[var(--series-secondary)]/20"
          >
            <ArrowDownLeft aria-hidden="true" className="size-4" /> Record
            repayment
          </Button>
        )}
      </div>
      {(loan.note || repayments.length > 0) && (
        <div className="mx-4 flex flex-col gap-2 border-t border-[var(--hairline)] py-3 @[25rem]:mx-6 @[36rem]:flex-row @[36rem]:items-start @[36rem]:justify-between @[36rem]:gap-6">
          {loan.note && (
            <p className="flex min-w-0 items-start gap-2 py-2 text-sm text-zinc-400">
              <StickyNote
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0"
              />
              <span className="whitespace-pre-wrap">{loan.note}</span>
            </p>
          )}
          {repayments.length > 0 && (
            <details className="group min-w-0 open:flex-1 @[36rem]:ml-auto @[36rem]:min-w-52 @[36rem]:open:min-w-[46%]">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg text-[13px] font-semibold text-zinc-300 hover:text-zinc-50 @[36rem]:justify-end">
                <History aria-hidden="true" className="size-4" />
                Repayment history{" "}
                <span className="rounded-md bg-zinc-800/60 px-1.5 text-xs leading-5">
                  {repayments.length}
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className="size-4 group-open:rotate-180 motion-safe:transition-transform"
                />
              </summary>
              <ul className="divide-y divide-zinc-800 rounded-xl bg-zinc-900/50 px-4">
                {repayments.map((payment) => (
                  <li key={payment.id} className="py-3 text-sm">
                    <div className="flex flex-wrap justify-between gap-x-2">
                      <time
                        dateTime={payment.paid_on}
                        className="text-zinc-400"
                      >
                        {formatDate(payment.paid_on)}
                      </time>
                      <span className="font-semibold">
                        {formatAmount(payment.amount)}
                      </span>
                    </div>
                    {payment.note && (
                      <p className="mt-1 whitespace-pre-wrap text-[13px] text-zinc-400">
                        {payment.note}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </article>
  );
}
