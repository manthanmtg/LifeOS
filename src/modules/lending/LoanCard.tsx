"use client";

import { ChevronDown, CircleCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { formatAmount, outstanding, type LendingRecord } from "./model";

function formatDate(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function LoanCard({
  record,
  borrower,
  onRepay,
  showBorrower = true,
}: {
  record: LendingRecord;
  borrower?: string;
  onRepay?: () => void;
  showBorrower?: boolean;
}) {
  const loan = record.payload;
  const balance = outstanding(loan);
  const settled = balance === 0;
  const repaidPercent = ((loan.principal - balance) / loan.principal) * 100;
  const repayments = [...loan.repayments].sort((a, b) =>
    b.paid_on.localeCompare(a.paid_on),
  );

  return (
    <article className="min-w-0 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          {showBorrower ? (
            <>
              <h3 className="break-words text-base font-semibold text-zinc-50">
                {borrower ?? loan.borrower_name}
              </h3>
              <p className="mt-1 text-sm text-zinc-400">
                Lent {formatDate(loan.lent_on)}
              </p>
            </>
          ) : (
            <h4 className="text-sm font-semibold text-zinc-200">
              Lent {formatDate(loan.lent_on)}
            </h4>
          )}
        </div>
        <div className="min-w-0 text-right">
          <p
            className={cn(
              "break-words text-lg font-semibold tabular-nums",
              settled ? "text-success" : "text-zinc-50",
            )}
          >
            {formatAmount(balance)}
          </p>
          <p className="text-xs text-zinc-400">
            {settled ? "Repaid in full" : "Outstanding"}
          </p>
        </div>
      </div>

      <div
        className="mt-4 h-1.5 overflow-hidden rounded-full bg-zinc-800"
        aria-hidden="true"
      >
        <div
          className={cn(
            "h-full rounded-full",
            settled ? "bg-success" : "bg-accent",
          )}
          style={{ width: `${repaidPercent}%` }}
        />
      </div>
      <div className="mt-2 flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs text-zinc-400">
        <span>{formatAmount(loan.principal)} lent</span>
        {loan.due_on && <span>Due {formatDate(loan.due_on)}</span>}
      </div>
      {loan.note && (
        <p className="mt-3 whitespace-pre-wrap break-words text-sm text-zinc-300">
          {loan.note}
        </p>
      )}

      <div className="mt-4 border-t border-zinc-800 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-xs text-zinc-400">
            {settled && (
              <CircleCheck aria-hidden="true" className="size-4 text-success" />
            )}
            {repayments.length}{" "}
            {repayments.length === 1 ? "repayment" : "repayments"}
          </p>
          {onRepay && !settled && (
            <Button
              type="button"
              variant="outline"
              className="h-11 w-full text-sm normal-case tracking-normal sm:w-auto"
              onClick={onRepay}
            >
              Record repayment
            </Button>
          )}
        </div>
        {repayments.length > 0 && (
          <details className="group mt-3">
            <summary className="flex cursor-pointer list-none items-center gap-2 rounded text-sm font-medium text-zinc-300 focus-visible:outline-accent">
              <ChevronDown
                aria-hidden="true"
                className="size-4 group-open:rotate-180"
              />
              Repayment history
            </summary>
            <ul className="mt-2 divide-y divide-zinc-800">
              {repayments.map((payment) => (
                <li
                  key={payment.id}
                  className="grid grid-cols-[1fr_auto] gap-x-3 py-2 text-sm"
                >
                  <time dateTime={payment.paid_on} className="text-zinc-400">
                    {formatDate(payment.paid_on)}
                  </time>
                  <span className="font-medium tabular-nums text-zinc-200">
                    {formatAmount(payment.amount)}
                  </span>
                  {payment.note && (
                    <p className="col-span-2 whitespace-pre-wrap break-words text-xs text-zinc-400">
                      {payment.note}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </article>
  );
}
