"use client";

import { useState } from "react";
import Link from "@/components/shell/AdminNavigation";
import { HandCoins, Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { AdminModuleSkeleton } from "@/components/ui/Skeletons";
import LoanCard from "./LoanCard";
import LoanDialog from "./LoanDialog";
import { formatAmount, outstanding, type LendingRecord } from "./model";
import { useLending } from "./useLending";

export default function LendingAdminView() {
  const { data, setData, error, retry } = useLending();
  const [dialog, setDialog] = useState<"new" | LendingRecord | null>(null);

  function handleSave(saved: LendingRecord) {
    setData((current) => {
      if (!current) return current;
      const loans = [
        saved,
        ...current.loans.filter((loan) => loan._id !== saved._id),
      ];
      loans.sort((a, b) => b.payload.lent_on.localeCompare(a.payload.lent_on));
      return { ...current, loans };
    });
    setDialog(null);
  }

  if (error) {
    return (
      <div className="space-y-3 p-6">
        <h1 className="text-2xl font-semibold text-zinc-50">Lending</h1>
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
        <Button variant="outline" onClick={retry}>
          Try again
        </Button>
      </div>
    );
  }
  if (!data) return <AdminModuleSkeleton />;

  const { loans, borrowers } = data;
  const names = new Map(borrowers.map(({ _id, name }) => [_id, name]));
  const total = loans.reduce(
    (value, record) => value + outstanding(record.payload),
    0,
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-5 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-50">
            Lending
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Track money you’ve lent and repayments you’ve received.
          </p>
        </div>
        {borrowers.length > 0 && (
          <Button
            onClick={() => setDialog("new")}
            className="h-11 gap-2 text-sm normal-case tracking-normal"
          >
            <Plus aria-hidden="true" className="size-4" /> Record loan
          </Button>
        )}
      </header>
      <section
        aria-label="Lending summary"
        className="rounded-2xl border border-accent/25 bg-accent/5 px-5 py-6 sm:px-7"
      >
        <HandCoins aria-hidden="true" className="mb-3 size-6 text-accent" />
        <p className="text-sm font-medium text-zinc-400">Total outstanding</p>
        <p
          className="mt-1 break-words text-4xl font-semibold tracking-tight tabular-nums text-zinc-50"
          aria-live="polite"
        >
          {formatAmount(total)}
        </p>
      </section>

      {borrowers.length === 0 && (
        <p className="rounded-xl border border-zinc-800 p-4 text-sm text-zinc-400">
          Add a contact in{" "}
          <Link
            href="/admin/people"
            className="font-medium text-accent underline underline-offset-2"
          >
            People
          </Link>{" "}
          to record a new loan.
        </p>
      )}

      <section aria-labelledby="lending-loans">
        <h2
          id="lending-loans"
          className="mb-3 text-lg font-semibold text-zinc-100"
        >
          Loans
        </h2>
        {loans.length > 0 ? (
          <div className="grid items-start gap-3 lg:grid-cols-2">
            {loans.map((record) => (
              <LoanCard
                key={record._id}
                record={record}
                borrower={names.get(record.payload.borrower_id)}
                onRepay={() => setDialog(record)}
              />
            ))}
          </div>
        ) : (
          <p className="rounded-2xl border border-dashed border-zinc-800 px-5 py-8 text-center text-sm text-zinc-400">
            No loans recorded yet.
          </p>
        )}
      </section>

      {dialog && (
        <LoanDialog
          loan={dialog === "new" ? undefined : dialog}
          borrowers={borrowers}
          onClose={() => setDialog(null)}
          onSave={handleSave}
        />
      )}
    </div>
  );
}
