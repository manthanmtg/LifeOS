"use client";

import { useEffect, useState } from "react";
import {
  ListFilter,
  ArrowRight,
  FileDown,
  ReceiptText,
  Layers,
  RefreshCw,
  Files,
  Eye,
} from "lucide-react";
import MobileSpaceTabs, {
  usePhoneLayout,
  type SharedTab,
} from "./MobileSpaceTabs";
import SpaceSummary from "./SpaceSummary";
import LedgerItem from "./LedgerItem";
import LedgerFilters, { type LedgerQuery } from "./LedgerFilters";
import SpendingMix from "./SpendingMix";
import Dialog from "@/components/ui/Dialog";
import type {
  ExpenseSpaceBudget,
  ExpenseSpaceCategory,
  ExpenseSpaceNumberFormat,
  SharedExpenseBreakdownCategory,
} from "../types";
import { formatExpenseMoney } from "../format";

type Entry = {
  id: string;
  amount: number;
  currency: string;
  description: string;
  paid_to: string;
  category_id: string;
  subcategory_id?: string;
  date: string;
  payment_method?: string;
  reference?: string;
  notes?: string;
  tags: string[];
  receipt_url?: string;
  receipts: { filename: string; index: number }[];
};
type Data = {
  space: {
    name: string;
    description?: string;
    currency: string;
    number_format: ExpenseSpaceNumberFormat;
    budget?: ExpenseSpaceBudget;
    categories: ExpenseSpaceCategory[];
  };
  summary: { total: number; month: number; count: number };
  breakdown: SharedExpenseBreakdownCategory[];
  entries: Entry[];
  total: number;
  page: number;
  documents: { id: string; filename: string; size: number }[];
  documentTotal: number;
  docsPage: number;
};

const sections: Record<SharedTab, string> = {
  overview: "overview",
  expenses: "ledger",
  analytics: "analytics",
  docs: "documents",
};

function readSection(): SharedTab {
  return (
    (Object.keys(sections) as SharedTab[]).find(
      (key) => window.location.hash === "#" + sections[key],
    ) ?? "overview"
  );
}

export default function SharedExpenseSpace({ token }: { token: string }) {
  const [breakdownOpen, setBreakdownOpen] = useState(false);
  const phone = usePhoneLayout();
  const [tab, setTab] = useState<SharedTab>("overview");
  useEffect(() => {
    if (!phone) return;
    setBreakdownOpen(false);
    const sync = () => {
      setTab(readSection());
      document.scrollingElement?.scrollTo?.(0, 0);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [phone]);

  function selectTab(next: SharedTab) {
    setTab(next);
    window.location.hash = sections[next];
  }

  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState<LedgerQuery>({ sort: "date-desc" });
  const [refresh, setRefresh] = useState(0);
  const [updating, setUpdating] = useState(false);
  const [page, setPage] = useState(1);
  const [docsPage, setDocsPage] = useState(1);
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({
      page: String(page),
      docsPage: String(docsPage),
      search: filters.search ?? "",
      category: filters.categoryId ?? "",
      sort: filters.sort,
      ...(filters.paymentMethod && { payment_method: filters.paymentMethod }),
      ...(filters.dateFrom && { date_from: filters.dateFrom }),
      ...(filters.dateTo && { date_to: filters.dateTo }),
      ...(filters.notesOnly && { notes: "1" }),
    });
    setUpdating(true);
    fetch(`/api/shared/expense-space/${encodeURIComponent(token)}?${params}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok)
          throw new Error(
            response.status === 404
              ? "This share is unavailable. It may have been paused or deleted."
              : "Unable to load this share. Please try again.",
          );
        return response.json();
      })
      .then((result) => {
        if (controller.signal.aborted) return;
        setData(result);
        setError("");
      })
      .catch((cause) => {
        if (!controller.signal.aborted && cause.name !== "AbortError") {
          setData(null);
          setError(cause.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
          setUpdating(false);
        }
      });
    return () => controller.abort();
  }, [token, page, docsPage, filters, refresh]);
  if (loading)
    return (
      <main
        role="status"
        aria-label="Loading shared expense space"
        className="mx-auto max-w-6xl animate-pulse space-y-5 p-6"
      >
        <div className="h-40 rounded-3xl bg-zinc-800" />
        <div className="h-32 rounded-3xl bg-zinc-800" />
        <div className="h-72 rounded-3xl bg-zinc-800" />
      </main>
    );
  if (!data)
    return (
      <main className="mx-auto max-w-xl px-6 py-24">
        <h1 className="text-3xl font-bold text-zinc-50">Share unavailable</h1>
        <p role="alert" className="mt-4 text-zinc-400">
          {error}
        </p>
        <button
          className="mt-5 min-h-11 rounded-xl border border-zinc-700 px-4"
          onClick={() => {
            setLoading(true);
            setRefresh((r) => r + 1);
          }}
        >
          Try again
        </button>
      </main>
    );
  const { space, summary } = data;
  const money = (amount: number, currency = space.currency) =>
    formatExpenseMoney(amount, currency, space.number_format);
  const attachment = (kind: string, id: string, index?: number) =>
    `/api/shared/expense-space/${encodeURIComponent(token)}/attachment/${kind}/${encodeURIComponent(id)}${index === undefined ? "" : `?index=${index}`}`;
  const filtered = !!(
    filters.search ||
    filters.categoryId ||
    filters.paymentMethod ||
    filters.dateFrom ||
    filters.dateTo ||
    filters.notesOnly
  );
  const breakdown = (
    <div className="overflow-auto px-4 pb-4 sm:px-6 sm:pb-6">
      {data.breakdown.length === 0 ? (
        <p className="py-8 text-center text-sm text-zinc-400">
          No expenses have been added yet.
        </p>
      ) : (
        <table
          aria-labelledby="spending-breakdown-title"
          className="w-full table-fixed text-left text-xs sm:table-auto sm:text-sm [overflow-wrap:anywhere]"
        >
          <thead className="sticky top-0 bg-zinc-950 text-zinc-400">
            <tr className="border-b border-zinc-800">
              <th scope="col" className="py-3 pr-2">
                Category / subcategory
              </th>
              <th scope="col" className="w-1/5 px-1 py-3 text-right">
                Count
              </th>
              <th scope="col" className="py-3 pl-2 text-right">
                Total spent
              </th>
            </tr>
          </thead>
          {data.breakdown.map((category, index) => (
            <tbody
              key={index}
              className="border-b border-zinc-800 last:border-b-0"
            >
              <tr className="bg-zinc-900 font-semibold">
                <th scope="rowgroup" className="break-words pr-1">
                  {category.categoryId ? (
                    <button
                      type="button"
                      title={`Filter by ${category.category}`}
                      className="inline-flex min-h-11 max-w-full items-center gap-1.5 text-left text-accent hover:underline"
                      onClick={() => {
                        setPage(1);
                        setFilters((current) => ({
                          ...current,
                          categoryId: category.categoryId,
                        }));
                        if (phone) {
                          selectTab("expenses");
                          return;
                        }
                        setBreakdownOpen(false);
                        // Move focus after the dialog restores focus to the chart.
                        requestAnimationFrame(() => {
                          const ledger = document.getElementById("ledger");
                          ledger?.focus({ preventScroll: true });
                          ledger?.scrollIntoView?.({ block: "start" });
                        });
                      }}
                    >
                      {category.category}
                      <ListFilter size={14} className="shrink-0" />
                    </button>
                  ) : (
                    category.category
                  )}
                </th>
                <td className="px-2 py-2 text-right tabular-nums">
                  {category.count}
                </td>
                <td className="py-2 pl-2 text-right tabular-nums">
                  {money(category.amount, category.currency)}
                  {phone && summary.total > 0 && (
                    <div
                      className="mt-1.5 h-1 rounded-full bg-zinc-800"
                      aria-hidden="true"
                    >
                      <div
                        className="ml-auto h-full rounded-full bg-accent"
                        style={{
                          width:
                            Math.min(
                              100,
                              (category.amount / summary.total) * 100,
                            ) + "%",
                        }}
                      />
                    </div>
                  )}
                </td>
              </tr>
              {category.subcategories
                .filter(
                  (sub) =>
                    category.subcategories.length > 1 ||
                    sub.name !== "No subcategory",
                )
                .map((subcategory, subIndex) => (
                  <tr key={subIndex}>
                    <th
                      scope="row"
                      className="break-words py-2 pr-2 pl-3 font-normal text-zinc-300"
                    >
                      {subcategory.name}
                    </th>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {subcategory.count}
                    </td>
                    <td className="py-2 pl-2 text-right tabular-nums">
                      {money(subcategory.amount, category.currency)}
                    </td>
                  </tr>
                ))}
            </tbody>
          ))}
        </table>
      )}
    </div>
  );
  const overview = !phone || tab === "overview";
  return (
    <main className="min-h-screen bg-zinc-950 px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] text-zinc-100 sm:px-7 md:pb-16">
      {phone && <MobileSpaceTabs active={tab} onChange={selectTab} />}
      <div className="mx-auto max-w-6xl space-y-5 sm:space-y-7">
        <div className="flex min-h-16 flex-wrap items-center justify-between gap-2 border-b border-zinc-800 py-2">
          <div className="flex items-center gap-2 text-sm font-semibold tracking-tight text-zinc-200">
            <Layers size={21} className="text-accent" />
            Expense Spaces
          </div>
          <div className="flex items-center gap-2 text-sm text-zinc-300">
            {!phone && (
              <a
                href="#documents"
                className="flex min-h-11 items-center gap-2 px-2 hover:text-accent"
              >
                <Files size={17} />
                Docs ({data.documentTotal})
              </a>
            )}
            <button
              aria-label="Refresh shared space"
              onClick={() => setRefresh((r) => r + 1)}
              disabled={updating}
              className="grid size-11 place-items-center rounded-xl border border-zinc-800 hover:bg-zinc-900"
            >
              <RefreshCw
                size={16}
                className={updating ? "motion-safe:animate-spin" : ""}
              />
            </button>
          </div>
        </div>
        <div
          className="space-y-5 sm:space-y-7"
          id="space-tab-panel"
          role={phone ? "tabpanel" : undefined}
          aria-labelledby={phone ? `space-tab-${tab}` : undefined}
        >
          <header className="[overflow-wrap:anywhere]">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <h1
                className={
                  overview
                    ? "text-3xl font-bold tracking-tight text-zinc-50 sm:text-4xl"
                    : "text-xl font-bold tracking-tight text-zinc-100"
                }
              >
                {space.name}
              </h1>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-800/60 px-3 py-1 text-xs font-medium text-zinc-300">
                <Eye size={14} />
                Read-only
              </span>
            </div>
            {overview && space.description && (
              <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-400 sm:text-base">
                {space.description}
              </p>
            )}
          </header>
          {overview && (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-[1.25fr_1fr] lg:gap-5">
              <SpaceSummary
                space={space}
                total={summary.total}
                month={summary.month}
                count={summary.count}
              />
              <SpendingMix
                breakdown={data.breakdown}
                total={summary.total}
                opensDialog={!phone}
                open={() =>
                  phone ? selectTab("analytics") : setBreakdownOpen(true)
                }
              />
            </div>
          )}
          {phone && tab === "overview" && (
            <button
              type="button"
              className="flex min-h-12 w-full items-center justify-between rounded-xl bg-accent px-4 text-sm font-semibold text-zinc-950 hover:bg-accent-hover"
              onClick={() => selectTab("expenses")}
            >
              View ledger
              <ArrowRight size={18} />
            </button>
          )}
          {phone && tab === "analytics" && (
            <>
              <dl className="grid grid-cols-2 gap-3">
                {[
                  ["This month", money(summary.month)],
                  [
                    "Average expense",
                    summary.count ? money(summary.total / summary.count) : "—",
                  ],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-3.5"
                  >
                    <dt className="text-xs text-zinc-400">{label}</dt>
                    <dd className="mt-2 text-base font-semibold tracking-tight text-zinc-50 tabular-nums [overflow-wrap:anywhere]">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
              <section className="rounded-2xl border border-zinc-800 bg-zinc-900/50">
                <header className="p-4">
                  <h2
                    id="spending-breakdown-title"
                    className="text-lg font-semibold"
                  >
                    Spending breakdown
                  </h2>
                  <p className="mt-1 text-sm text-zinc-400">
                    All time · {money(summary.total)}
                  </p>
                </header>
                {breakdown}
              </section>
            </>
          )}
          {!phone && (
            <Dialog
              isOpen={breakdownOpen}
              onClose={() => setBreakdownOpen(false)}
              aria-labelledby="spending-breakdown-title"
              aria-describedby="spending-breakdown-description"
              className="flex max-h-[calc(100dvh-2rem)] max-w-2xl flex-col"
            >
              <header className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-800 p-4 sm:p-6">
                <div>
                  <h2
                    id="spending-breakdown-title"
                    className="text-xl font-bold"
                  >
                    Spending breakdown
                  </h2>
                  <p
                    id="spending-breakdown-description"
                    className="mt-1 text-sm text-zinc-400"
                  >
                    All expenses in this space
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBreakdownOpen(false)}
                  className="min-h-11 rounded-xl border border-zinc-700 px-3 text-sm font-medium hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  Close
                </button>
              </header>
              {breakdown}
            </Dialog>
          )}
          <section
            hidden={phone && tab !== "expenses"}
            id={phone ? undefined : "ledger"}
            tabIndex={-1}
            className="scroll-mt-4 space-y-4 focus:outline-none"
            aria-busy={updating}
          >
            <div className="flex items-center gap-3">
              <h2 className="text-xl font-semibold tracking-tight text-zinc-50 sm:text-2xl">
                Expenses
              </h2>
              <span
                aria-live="polite"
                className="rounded-full bg-zinc-800/70 px-2.5 py-1 text-xs font-medium tabular-nums text-zinc-200"
              >
                {filtered ? data.total + " of " + summary.count : data.total}
              </span>
            </div>
            <LedgerFilters
              categories={space.categories}
              filters={filters}
              update={(patch) => {
                setPage(1);
                setFilters((current) => ({ ...current, ...patch }));
              }}
              reset={() => {
                setPage(1);
                setFilters({ sort: "date-desc" });
              }}
            >
              <label className="min-h-11 grid-cols-[auto_1fr] items-center self-end text-sm">
                <input
                  type="checkbox"
                  checked={!!filters.notesOnly}
                  onChange={(event) => {
                    setPage(1);
                    setFilters({ ...filters, notesOnly: event.target.checked });
                  }}
                  className="size-5 accent-accent"
                />
                Only expenses with notes
              </label>
            </LedgerFilters>
            <div className="divide-y divide-zinc-800 rounded-2xl border border-zinc-800 bg-zinc-900/40">
              {data.entries.length === 0 && (
                <p className="py-10 text-center text-sm text-zinc-400">
                  {filtered
                    ? "No expenses match your filters."
                    : "No expenses have been added yet."}
                </p>
              )}
              {data.entries.map((entry) => (
                <LedgerItem
                  key={entry.id}
                  entry={entry}
                  space={space}
                  attachments={entry.receipts.map((receipt) => (
                    <a
                      key={receipt.index}
                      href={attachment("receipt", entry.id, receipt.index)}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex min-h-11 items-center gap-2 hover:underline"
                    >
                      <ReceiptText className="size-4 shrink-0" />
                      {receipt.filename}
                    </a>
                  ))}
                />
              ))}
            </div>
            <Pagination
              page={data.page}
              total={data.total}
              onChange={(next) => {
                setPage(next);
                if (phone) document.scrollingElement?.scrollTo?.(0, 0);
                else document.getElementById("ledger")?.scrollIntoView();
              }}
              label="Expense"
            />
          </section>
          <section
            hidden={phone && tab !== "docs"}
            id={phone ? undefined : "documents"}
            className="scroll-mt-4 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5"
          >
            <h2 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
              <Files className="text-accent" size={20} />
              Documents
            </h2>
            {data.documents.length === 0 ? (
              <div className="py-10 text-center md:py-0 md:text-left">
                <Files
                  aria-hidden="true"
                  className="mx-auto mb-4 size-9 text-zinc-400 md:hidden"
                />
                <p className="text-sm text-zinc-400 md:mt-5">
                  No documents have been added yet.
                </p>
              </div>
            ) : (
              <ul className="mt-5 divide-y divide-zinc-800">
                {data.documents.map((doc) => (
                  <li key={doc.id}>
                    <a
                      href={attachment("document", doc.id)}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="flex items-center justify-between gap-4 py-4 text-sm text-zinc-100 hover:text-accent"
                    >
                      <span className="min-w-0 break-all">
                        <FileDown className="mr-2 inline h-4 w-4" />
                        {doc.filename}
                      </span>
                      <span className="shrink-0 text-xs text-zinc-400">
                        {Math.max(1, Math.ceil(doc.size / 1024))} KB
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
            <Pagination
              page={data.docsPage}
              total={data.documentTotal}
              onChange={(next) => {
                setDocsPage(next);
                if (phone) document.scrollingElement?.scrollTo?.(0, 0);
              }}
              label="Document"
            />
          </section>
        </div>
      </div>
    </main>
  );
}
function Pagination({
  page,
  total,
  onChange,
  label,
}: {
  page: number;
  total: number;
  onChange: (page: number) => void;
  label: string;
}) {
  const pages = Math.ceil(total / 25);
  if (pages <= 1 && page <= 1) return null;
  return (
    <nav
      aria-label={`${label} pages`}
      className="mt-5 flex items-center justify-between gap-3 text-sm"
    >
      <button
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        className="min-h-11 rounded-lg border border-zinc-700 px-3 py-2 disabled:opacity-40"
      >
        Previous
      </button>
      <span className="text-zinc-400">
        Page {page} of {Math.max(pages, 1)}
      </span>
      <button
        disabled={page >= pages}
        onClick={() => onChange(page + 1)}
        className="min-h-11 rounded-lg border border-zinc-700 px-3 py-2 disabled:opacity-40"
      >
        Next
      </button>
    </nav>
  );
}
