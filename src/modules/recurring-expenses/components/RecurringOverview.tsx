"use client";

import { useMemo, useState } from "react";
import { CalendarDays } from "lucide-react";
import { formatCurrency, type NumberFormat } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import {
  daysUntil,
  buildRecurringAnalytics,
  getActiveCurrencies,
  selectInitialAnalyticsCurrency,
  type RecurringAnalytics,
} from "../analytics";
import { getRecurringCurrencySymbol } from "../config";
import type { RecurringExpense } from "../types";

const colors = [
  "var(--series-primary)",
  "var(--ink-chart)",
  "var(--series-third)",
  "var(--series-fourth)",
  "var(--series-secondary)",
  "var(--accent)",
];

function Allocation({
  categories,
  selected,
  onSelect,
}: {
  categories: RecurringAnalytics["categories"];
  selected: string | null;
  onSelect: (name: string | null) => void;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const focus =
    categories.find((c) => c.name === (hover ?? selected)) ?? categories[0];
  if (!focus?.share) return null;
  const total = 100;
  const starts = [0];
  for (const category of categories) {
    starts.push(starts[starts.length - 1] + category.share * total);
  }
  return (
    <div className="relative size-28 shrink-0 sm:size-36">
      <svg
        viewBox="0 0 120 120"
        className="size-full -rotate-90"
        aria-label="Filter by share of recurring expenses"
      >
        {categories.map(({ name, share }, index) => {
          if (!share) return null;
          const length =
            share * total -
            (categories.length === 1 ? 0 : Math.min(0.65, share * 20));
          const toggle = () => onSelect(selected === name ? null : name);
          return (
            <circle
              key={name}
              cx="60"
              cy="60"
              r="51"
              pathLength={total}
              fill="none"
              stroke={colors[index % colors.length]}
              strokeWidth={focus.name === name ? 15 : 11}
              strokeDasharray={`${length} ${total - length}`}
              strokeDashoffset={-starts[index]}
              className="cursor-pointer transition-[stroke-width,opacity] focus:outline-none"
              opacity={hover || selected ? (focus.name === name ? 1 : 0.55) : 1}
              role="button"
              tabIndex={0}
              aria-pressed={selected === name}
              aria-label={`Filter by ${name}, ${Math.round(share * 100)}%`}
              onFocus={() => setHover(name)}
              onBlur={() => setHover(null)}
              onPointerEnter={() => setHover(name)}
              onPointerLeave={() => setHover(null)}
              onClick={toggle}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  toggle();
                }
              }}
            >
              <title>
                {name} · {Math.round(share * 100)}%
              </title>
            </circle>
          );
        })}
      </svg>
      <div className="absolute inset-[20%] rounded-full focus-within:ring-2 focus-within:ring-current flex flex-col items-center justify-center">
        <select
          aria-label="Filter by expense category"
          value={selected ?? ""}
          onChange={(e) => onSelect(e.target.value || null)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.name} value={c.name}>
              {c.name} · {(c.share * 100).toFixed(1)}%
            </option>
          ))}
        </select>
        <span className="text-xl font-bold tracking-tight sm:text-2xl">
          {Math.round(focus.share * 100)}%
        </span>
        <span className="max-w-full truncate text-xs font-medium">
          {focus.name}
        </span>
      </div>
    </div>
  );
}

interface Props {
  expenses: RecurringExpense[];
  now: number;
  defaultCurrency: string;
  numberFormat: NumberFormat;
  category: string | null;
  onCategory: (category: string | null, currency: string) => void;
  onEdit: (expense: RecurringExpense) => void;
  yearly: boolean;
  onYearly: (yearly: boolean) => void;
}

export default function RecurringOverview({
  expenses,
  now,
  defaultCurrency,
  numberFormat,
  category,
  onCategory,
  onEdit,
  yearly,
  onYearly,
}: Props) {
  const [preferred, setPreferred] = useState("");
  const [expanded, setExpanded] = useState(false);
  const currencies = getActiveCurrencies(expenses);
  const currency = currencies.includes(preferred)
    ? preferred
    : selectInitialAnalyticsCurrency(expenses, defaultCurrency);
  const summary = useMemo(
    () =>
      buildRecurringAnalytics(expenses, {
        currency,
        now,
        includeAllCategories: true,
      }),
    [expenses, currency, now],
  );
  const money = (amount: number) =>
    formatCurrency(amount, getRecurringCurrencySymbol(currency), numberFormat);
  const upcoming = expenses
    .filter(
      ({ payload: p }) =>
        p.is_active &&
        p.currency === currency &&
        (daysUntil(p.next_renewal_date, now) ?? -1) >= 0,
    )
    .sort(
      (a, b) =>
        Date.parse(a.payload.next_renewal_date) -
        Date.parse(b.payload.next_renewal_date),
    );
  return (
    <div className="grid items-start gap-4 @4xl:grid-cols-[1.1fr_1fr]">
      <section
        aria-label="Recurring totals"
        className="flex min-w-0 items-center justify-between gap-2 self-stretch rounded-2xl bg-(--ink-panel) p-4 text-(--ink-text) sm:p-6"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg bg-(--ink-text)/10 p-0.5 text-xs font-medium">
              {["Monthly", "Yearly"].map((label, i) => (
                <button
                  key={label}
                  aria-pressed={yearly === !!i}
                  onClick={() => onYearly(!!i)}
                  className={cn(
                    "rounded-md px-2 py-1.5 hover:bg-(--ink-text)/10",
                    yearly === !!i && "bg-(--ink-text)/20",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            {currencies.length > 1 && (
              <select
                aria-label="Summary currency"
                className="bg-transparent text-sm"
                value={currency}
                onChange={(e) => {
                  setPreferred(e.target.value);
                  onCategory(null, e.target.value);
                }}
              >
                {currencies.map((code) => (
                  <option className="bg-zinc-900 text-zinc-100" key={code}>
                    {code}
                  </option>
                ))}
              </select>
            )}
          </div>
          <p className="mt-3 wrap-anywhere text-[clamp(1.5rem,4cqw,2.75rem)] font-bold leading-tight tracking-tight tabular-nums">
            {money(yearly ? summary.annualizedBurn : summary.monthlyBurn)}
          </p>
          <p className="mt-1 wrap-anywhere text-sm opacity-85">
            {money(yearly ? summary.monthlyBurn : summary.annualizedBurn)} per{" "}
            {yearly ? "month" : "year"}
          </p>
          <p className="mt-4 text-sm">
            {summary.activeCount} active expense
            {summary.activeCount === 1 ? "" : "s"}
          </p>
        </div>
        <Allocation
          categories={summary.categories}
          selected={category}
          onSelect={(name) => onCategory(name, currency)}
        />
      </section>
      <section
        aria-label="Upcoming payments"
        className="min-w-0 self-stretch rounded-2xl border border-zinc-800 bg-zinc-900 px-4 py-3 sm:px-5"
      >
        <div className="mb-1 flex min-h-8 items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight text-zinc-50">
            <CalendarDays className="size-4 text-zinc-400" />
            Upcoming payments
          </h2>
          {upcoming.length > 3 && (
            <button
              className="text-sm font-medium text-zinc-300 hover:underline"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? "Show less" : "View all"}
            </button>
          )}
        </div>
        {!upcoming.length && (
          <p className="py-6 text-sm text-zinc-400">
            No upcoming payments scheduled.
          </p>
        )}
        <div
          className={cn(
            "divide-y divide-zinc-800/70",
            expanded && "max-h-72 overflow-y-auto",
          )}
        >
          {(expanded ? upcoming : upcoming.slice(0, 3)).map((expense) => {
            const p = expense.payload;
            const date = new Date(p.next_renewal_date);
            return (
              <button
                key={expense._id}
                onClick={() => onEdit(expense)}
                className="flex min-h-12 w-full items-center gap-3 py-1 text-left text-sm text-zinc-100 hover:text-accent"
              >
                <time
                  dateTime={p.next_renewal_date}
                  title={date.toLocaleDateString("en-GB", {
                    dateStyle: "medium",
                    timeZone: "UTC",
                  })}
                  className="grid w-10 shrink-0 place-items-center rounded-lg bg-accent/10 py-0.5 text-xs font-medium leading-4"
                >
                  <span>
                    {date.toLocaleString("en-GB", {
                      month: "short",
                      timeZone: "UTC",
                    })}
                  </span>
                  <strong className="text-sm leading-4">
                    {String(date.getUTCDate()).padStart(2, "0")}
                  </strong>
                </time>
                <span className="min-w-0 flex-1 truncate font-medium">
                  {p.name}
                </span>
                <span className="font-semibold tabular-nums">
                  {money(p.cost)}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
