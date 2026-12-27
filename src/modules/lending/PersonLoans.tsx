"use client";

import { useId } from "react";
import { HandCoins } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import LoanCard from "./LoanCard";
import { formatAmount, outstanding } from "./model";
import { useLending } from "./useLending";

export default function PersonLoans({ personId }: { personId: string }) {
  const headingId = useId();
  const { data, error, retry } = useLending(personId);
  const loans = data?.loans;
  return (
    <section
      aria-labelledby={headingId}
      className="rounded-2xl border border-zinc-800/40 bg-zinc-900/40 p-5"
    >
      <h3
        id={headingId}
        className="mb-3 flex items-center gap-2 text-sm font-semibold text-zinc-200"
      >
        <HandCoins aria-hidden="true" className="size-4 text-accent" /> Lending
      </h3>
      {error ? (
        <div className="space-y-2">
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
          <Button variant="outline" size="sm" onClick={retry}>
            Try again
          </Button>
        </div>
      ) : !loans ? (
        <div role="status" aria-label="Loading loans" className="space-y-2">
          <SkeletonBlock className="h-5 w-32" />
          <SkeletonBlock className="h-20 w-full" />
        </div>
      ) : loans.length === 0 ? (
        <p className="text-sm text-zinc-400">
          No loans recorded for this contact.
        </p>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-zinc-400">
            <span className="font-semibold tabular-nums text-zinc-100">
              {formatAmount(
                loans.reduce(
                  (total, record) => total + outstanding(record.payload),
                  0,
                ),
              )}
            </span>{" "}
            outstanding
          </p>
          {loans.map((record) => (
            <LoanCard key={record._id} record={record} showBorrower={false} />
          ))}
        </div>
      )}
    </section>
  );
}
