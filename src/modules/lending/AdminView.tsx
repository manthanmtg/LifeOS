"use client";

import { useMemo, useState } from "react";
import Link from "@/components/shell/AdminNavigation";
import { CircleCheck, HandCoins, Plus, Search, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { AdminModuleSkeleton } from "@/components/ui/Skeletons";
import { cn } from "@/lib/utils";
import LoanCard from "./LoanCard";
import LoanDialog from "./LoanDialog";
import LendingSummary from "./LendingSummary";
import { outstanding, type LendingRecord } from "./model";
import { useLending } from "./useLending";

const filters = ["All", "Open", "Repaid"] as const;
type Filter = (typeof filters)[number];

export default function LendingAdminView() {
  const { data, setData, error, retry } = useLending();
  const [dialog, setDialog] = useState<"new" | LendingRecord | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<Filter>("All");
  const [notice, setNotice] = useState("");

  const portfolio = useMemo(() => {
    if (!data) return null;
    const names = new Map(data.borrowers.map(({ _id, name }) => [_id, name]));
    const ids = new Set<string>();
    let lent = 0,
      balance = 0,
      open = 0;
    const rows = data.loans.map((record) => {
      const loan = record.payload;
      const remaining = outstanding(loan);
      ids.add(loan.borrower_id);
      lent += loan.principal;
      balance += remaining;
      if (remaining > 0) open++;
      return {
        record,
        name: names.get(loan.borrower_id) ?? loan.borrower_name,
        remaining,
      };
    });
    return {
      rows,
      names,
      lent,
      balance,
      borrowers: ids.size,
      counts: { All: rows.length, Open: open, Repaid: rows.length - open },
    };
  }, [data]);

  function clearFilters() {
    setQuery("");
    setStatus("All");
  }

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
    if (dialog === "new") clearFilters();
    setNotice(
      dialog === "new"
        ? "Loan recorded."
        : outstanding(saved.payload) === 0
          ? "Repayment recorded. Loan repaid in full."
          : "Repayment recorded.",
    );
    setDialog(null);
  }

  if (error) {
    return (
      <div className="surface space-y-3 p-6">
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
  if (!portfolio || !data) return <AdminModuleSkeleton />;

  const { borrowers } = data;
  const { rows, names, counts } = portfolio;
  const search = query.trim().toLowerCase();
  const visible = rows.filter(({ record, name, remaining }) => {
    if (status === "Open" && remaining === 0) return false;
    if (status === "Repaid" && remaining > 0) return false;
    return (
      !search ||
      name.toLowerCase().includes(search) ||
      record.payload.note?.toLowerCase().includes(search)
    );
  });
  const hasLoans = rows.length > 0;
  const createButton = borrowers.length > 0 && (
    <Button
      onClick={() => setDialog("new")}
      className="h-11 gap-2 rounded-xl text-sm font-semibold normal-case tracking-normal shadow-sm"
    >
      <Plus aria-hidden="true" className="size-4" /> Record loan
    </Button>
  );

  return (
    <div className="@container space-y-5 tabular-nums [overflow-wrap:anywhere]">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Lending
        </h1>
        {hasLoans && createButton}
      </header>
      {hasLoans && (
        <LendingSummary
          lent={portfolio.lent}
          balance={portfolio.balance}
          open={counts.Open}
          borrowers={portfolio.borrowers}
        />
      )}
      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl bg-success/10 pl-4 pr-1 text-sm font-medium text-zinc-200"
        >
          <CircleCheck
            aria-hidden="true"
            className="size-4 shrink-0 text-[var(--series-secondary)]"
          />
          {notice}
          <button
            type="button"
            className="ml-auto grid size-11 shrink-0 place-items-center rounded-xl hover:bg-success/10"
            aria-label="Dismiss confirmation"
            onClick={() => setNotice("")}
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
      )}

      {!hasLoans ? (
        <section className="surface px-6 py-12 text-center">
          <div className="mx-auto grid size-16 place-items-center rounded-2xl bg-[var(--ink-panel)] text-[var(--ink-chart)]">
            <HandCoins aria-hidden="true" className="size-8" />
          </div>
          <h2 className="mt-5 text-xl font-bold tracking-tight">
            No loans recorded yet
          </h2>
          <p className="mx-auto mb-5 mt-2 max-w-sm text-sm leading-relaxed text-zinc-400">
            {borrowers.length
              ? "Record a loan to track how much you’ve lent and what’s been paid back."
              : "Add a contact in People to record your first loan."}
          </p>
          {createButton || (
            <Link
              className="inline-flex min-h-11 items-center rounded-xl bg-zinc-50 px-4 text-sm font-semibold text-zinc-950 hover:bg-zinc-200"
              href="/admin/people"
            >
              Open People
            </Link>
          )}
        </section>
      ) : (
        <section aria-labelledby="lending-loans" className="space-y-4 pt-1">
          {!borrowers.length && (
            <p className="text-sm text-zinc-400">
              Add a contact in{" "}
              <Link
                className="font-semibold text-zinc-200 underline underline-offset-2"
                href="/admin/people"
              >
                People
              </Link>{" "}
              to record a new loan.
            </p>
          )}
          <div className="flex flex-col gap-3 @min-[40rem]:flex-row @min-[40rem]:items-center @min-[40rem]:justify-between">
            <div className="flex items-center gap-4">
              <h2
                id="lending-loans"
                className="sr-only text-xl font-bold tracking-tight @min-[44rem]:not-sr-only"
              >
                Loans
              </h2>
              <div
                role="group"
                aria-label="Loan status"
                className="flex w-full rounded-xl bg-zinc-800/50 p-1 @min-[40rem]:w-auto"
              >
                {filters.map((filter) => (
                  <button
                    key={filter}
                    type="button"
                    aria-pressed={status === filter}
                    onClick={() => setStatus(filter)}
                    className={cn(
                      "flex min-h-11 flex-auto items-center justify-center gap-1.5 rounded-lg px-1 text-sm font-semibold transition-colors @min-[40rem]:px-3.5",
                      status === filter
                        ? "bg-[var(--surface)] text-zinc-50 shadow-sm"
                        : "text-zinc-400 hover:text-zinc-100",
                    )}
                  >
                    {filter}{" "}
                    <span
                      className={cn(
                        "min-w-5 rounded-md px-1 text-xs leading-5",
                        status === filter
                          ? "bg-accent/15 text-[color-mix(in_srgb,var(--accent)_55%,var(--zinc-50))]"
                          : "bg-zinc-800/60",
                      )}
                    >
                      {counts[filter]}
                    </span>
                  </button>
                ))}
              </div>
            </div>
            <label className="relative min-w-0 @min-[40rem]:w-72">
              <span className="sr-only">Search by borrower or note</span>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-zinc-400"
              />
              <input
                type="search"
                placeholder="Search by borrower or note"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-zinc-800 bg-[var(--surface)] py-2 pl-10 pr-3 text-base placeholder:text-zinc-500 focus:border-accent sm:text-sm"
              />
            </label>
          </div>
          {(search || status !== "All") && (
            <p
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className="sr-only"
            >
              {visible.length === 1
                ? "1 loan found"
                : `${visible.length} loans found`}
            </p>
          )}
          {visible.map(({ record, name, remaining }) => (
            <LoanCard
              key={record._id}
              record={record}
              balance={remaining}
              borrower={name}
              onRepay={() => setDialog(record)}
            />
          ))}
          {!visible.length && (
            <div className="surface space-y-3 p-7 text-center">
              <p className="font-semibold">
                {search
                  ? "No matching loans"
                  : status === "Open"
                    ? "No open loans"
                    : "No loans repaid in full"}
              </p>
              <Button
                className="h-11 text-sm normal-case tracking-normal"
                variant="outline"
                onClick={clearFilters}
              >
                Clear filters
              </Button>
            </div>
          )}
        </section>
      )}
      {dialog && (
        <LoanDialog
          loan={dialog === "new" ? undefined : dialog}
          borrowers={borrowers}
          borrowerName={
            dialog === "new" ? undefined : names.get(dialog.payload.borrower_id)
          }
          onClose={() => setDialog(null)}
          onSave={handleSave}
        />
      )}
    </div>
  );
}
