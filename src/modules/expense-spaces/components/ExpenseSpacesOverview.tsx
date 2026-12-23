"use client";

import { useMemo, useState } from "react";
import {
  Archive,
  Ellipsis,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  Link2,
  Plus,
  Search,
  WalletCards,
  Layers,
} from "lucide-react";
import ActionMenu from "@/components/ui/ActionMenu";
import { Button } from "@/components/ui/Button";
import { Contours } from "./SpaceSummary";
import { ShareDialog } from "./ExpenseSpaceShareManager";
import { cn } from "@/lib/utils";
import type { ExpenseSpaceSummary } from "../types";

interface Props {
  spaces: ExpenseSpaceSummary[];
  status: "active" | "archived" | "all";
  onStatusChange: (status: "active" | "archived" | "all") => void;
  onOpen: (spaceId: string) => void;
  onCreate: () => void;
  onOpenAnalytics: () => void;
}

import { formatExpenseMoney, expenseDate } from "../format";
export default function ExpenseSpacesOverview({
  spaces,
  status,
  onStatusChange,
  onOpen,
  onCreate,
  onOpenAnalytics,
}: Props) {
  const [search, setSearch] = useState("");
  const [sharesOpen, setSharesOpen] = useState(false);
  const visible = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("en-US");
    return spaces.filter((space) => {
      if (status !== "all" && space.payload.status !== status) return false;
      if (!query) return true;
      return `${space.payload.name} ${space.payload.description ?? ""}`
        .toLocaleLowerCase("en-US")
        .includes(query);
    });
  }, [search, spaces, status]);

  const active = spaces.filter(
    (space) => space.payload.status === "active",
  ).length;
  const secondaryActions = (
    <>
      <Button
        variant="outline"
        onClick={() => setSharesOpen(true)}
        aria-haspopup="dialog"
      >
        <Link2 size={17} className="mr-2" />
        Public shares
      </Button>
      <Button
        variant="outline"
        onClick={onOpenAnalytics}
        disabled={!spaces.length}
      >
        <BarChart3 size={17} className="mr-2" />
        All analytics
      </Button>
    </>
  );
  return (
    <div className="@container space-y-4 sm:space-y-6">
      <header className="flex flex-col gap-5 @4xl:flex-row @4xl:items-center @4xl:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-50 @xl:text-4xl">
            Expense Spaces
          </h1>
          <p className="mt-2 flex items-center gap-2 text-sm text-zinc-400">
            <Layers className="text-accent" size={16} />
            {active} active · {spaces.length - active} archived
          </p>
        </div>
        <div className="flex gap-2 @xl:flex-wrap [&_button]:h-11 [&_button]:px-3 [&_button]:text-sm [&_button]:normal-case [&_button]:tracking-normal">
          <div className="hidden @xl:contents">{secondaryActions}</div>
          <Button
            onClick={onCreate}
            className="flex-1 @xl:flex-none bg-accent hover:bg-accent-hover"
          >
            <Plus size={18} className="mr-2" />
            New expense space
          </Button>
          <div className="@xl:hidden">
            <ActionMenu icon={Ellipsis} label="More space actions">
              <div className="grid gap-1">{secondaryActions}</div>
            </ActionMenu>
          </div>
        </div>
      </header>
      {sharesOpen && (
        <ShareDialog spaces={spaces} onClose={() => setSharesOpen(false)} />
      )}
      <div className="grid gap-2 border-t border-zinc-800 pt-5 @xs:grid-cols-[minmax(0,1fr)_minmax(9rem,11rem)]">
        <label className="relative block">
          <span className="sr-only">Search expense spaces</span>
          <Search
            aria-hidden="true"
            className="absolute left-3 top-3.5 h-4 w-4 text-zinc-500"
          />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search spaces"
            className="h-11 w-full rounded-xl border border-zinc-800 bg-zinc-900 pl-10 pr-3 text-base text-zinc-50 outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
          />
        </label>
        <label>
          <span className="sr-only">Space status</span>
          <select
            aria-label="Space status"
            value={status}
            onChange={(event) =>
              onStatusChange(
                event.target.value as "active" | "archived" | "all",
              )
            }
            className="h-11 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 text-base text-zinc-50 outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
          >
            <option value="active">Active spaces</option>
            <option value="archived">Archived spaces</option>
            <option value="all">All spaces</option>
          </select>
        </label>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-zinc-700 bg-zinc-900/30 px-5 py-14 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-zinc-900 text-zinc-400">
            <WalletCards aria-hidden="true" className="h-7 w-7" />
          </div>
          <h2 className="mt-5 text-xl font-semibold text-zinc-50">
            {spaces.length === 0
              ? "Create your first expense space"
              : "No spaces match this view"}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-zinc-400">
            Track House Renovation, Pet Expenses, Estate Expenses, or any
            project that deserves a clean ledger of its own.
          </p>
          {spaces.length === 0 && (
            <Button type="button" onClick={onCreate} className="mt-6 h-11">
              <Plus aria-hidden="true" className="mr-2 h-4 w-4" /> Create a
              space
            </Button>
          )}
        </div>
      ) : (
        <div className="grid gap-4 @2xl:grid-cols-2 @5xl:grid-cols-3">
          {visible.map((space, index) => {
            const budget = space.payload.budget;
            const spendForBudget =
              budget?.cadence === "monthly"
                ? space.summary.this_month_spend
                : space.summary.total_spend;
            const progress = budget
              ? Math.min(100, (spendForBudget / budget.amount) * 100)
              : 0;
            return (
              <button
                key={space._id}
                type="button"
                aria-label={`Open ${space.payload.name}`}
                onClick={() => onOpen(space._id)}
                className="group flex min-w-0 touch-manipulation flex-col overflow-hidden active:border-accent active:bg-accent/10 rounded-3xl border border-zinc-800 bg-zinc-900/60 text-left transition duration-200 hover:border-accent/60 focus-visible:outline-accent motion-safe:hover:-translate-y-0.5 [overflow-wrap:anywhere]"
              >
                <div
                  className={cn(
                    "relative flex w-full flex-1 flex-col items-start bg-linear-to-br from-current/10 to-transparent p-5",
                    [
                      "text-accent",
                      "text-success",
                      "text-warning",
                      "text-zinc-300",
                    ][index % 4],
                  )}
                >
                  <Contours />
                  <div className="relative flex w-full items-center justify-between gap-2">
                    <span className="grid size-10 place-items-center rounded-xl border border-current/20 bg-zinc-950/50 text-lg font-bold">
                      {Array.from(space.payload.name)[0]?.toUpperCase()}
                    </span>
                    {space.payload.status === "archived" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-zinc-950/70 px-2 py-1 text-xs text-warning">
                        <Archive size={14} />
                        Archived
                      </span>
                    )}
                    <ArrowUpRight
                      size={20}
                      className="transition-transform motion-safe:group-hover:translate-x-0.5"
                    />
                  </div>
                  <h2 className="relative mt-4 text-xl font-semibold tracking-tight text-zinc-50">
                    {space.payload.name}
                  </h2>
                  {space.payload.description && (
                    <p className="relative mt-1 line-clamp-2 text-sm leading-5 text-zinc-300">
                      {space.payload.description}
                    </p>
                  )}
                </div>
                <div className="w-full p-5 pt-2">
                  <p className="text-xs font-medium text-zinc-400">
                    Total spent
                  </p>
                  <p className="mt-1 text-2xl font-bold tracking-tight text-zinc-50 tabular-nums">
                    {formatExpenseMoney(
                      space.summary.total_spend,
                      space.payload.currency,
                      space.payload.number_format,
                    )}
                  </p>
                  <div className="mt-4 min-h-9 text-xs text-zinc-300">
                    {budget ? (
                      <>
                        <div className="flex flex-wrap justify-between gap-1">
                          <span>
                            {budget.cadence === "monthly" ? "Monthly" : "Total"}{" "}
                            budget ·{" "}
                            {formatExpenseMoney(
                              budget.amount,
                              space.payload.currency,
                              space.payload.number_format,
                            )}
                          </span>
                          <span
                            className={cn(
                              "font-semibold",
                              spendForBudget > budget.amount && "text-danger",
                            )}
                          >
                            {Math.round((spendForBudget / budget.amount) * 100)}
                            %
                          </span>
                        </div>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-800">
                          <div
                            className={cn(
                              "h-full rounded-full",
                              spendForBudget > budget.amount
                                ? "bg-danger"
                                : progress >= 90
                                  ? "bg-warning"
                                  : "bg-accent",
                            )}
                            style={{ width: progress + "%" }}
                          />
                        </div>
                      </>
                    ) : (
                      <p>No budget configured</p>
                    )}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800 pt-4 text-xs text-zinc-400">
                    <span>
                      {space.summary.entry_count}{" "}
                      {space.summary.entry_count === 1 ? "expense" : "expenses"}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays size={14} />
                      {space.summary.last_entry_date
                        ? expenseDate(space.summary.last_entry_date)
                        : "No entries yet"}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
