"use client";

import { useState } from "react";
import {
  BellOff,
  CalendarDays,
  ChevronRight,
  House,
  Laptop,
  Monitor,
  Package,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  WashingMachine,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  button,
  categories,
  dateLabel,
  days,
  heading,
  identity,
  panel,
  statuses,
  type Inventory,
  type Item,
  type Status,
} from "./inventory";

const icons = {
  computer: Laptop,
  electronics: Monitor,
  appliance: WashingMachine,
  home: House,
  mobile: Smartphone,
  other: Package,
};
export function ItemIcon({ item }: { item: Item }) {
  const Icon = icons[item.payload.category] ?? Package;
  return (
    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
      <Icon className="size-5" aria-hidden="true" />
    </span>
  );
}
const colors = {
  active: "bg-success/10 before:bg-success",
  expiring: "bg-warning/15 before:bg-warning",
  expired: "bg-danger/10 before:bg-danger",
  upcoming: "bg-accent/10 before:bg-accent",
};
function Badge({ status }: { status: Status }) {
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-zinc-100 before:size-1.5 before:rounded-full",
        status === "unknown" || status === "sold" || status === "retired"
          ? "bg-zinc-800/60 before:bg-zinc-400"
          : colors[status],
      )}
    >
      {statuses[status]}
    </span>
  );
}

export function Summary({
  data,
  select,
}: {
  data: Inventory;
  select: (item: Item) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const { covered, owned, expired, missing, expiries } = data;
  const share = owned ? (100 * covered) / owned : 0;
  return (
    <div className="grid gap-4 @4xl:grid-cols-[1fr_1.1fr]">
      <section
        aria-labelledby="warranty-summary-covered-heading"
        className="grid min-h-48 grid-cols-[1.5fr_1fr] items-center gap-2 rounded-2xl bg-(--ink-panel) p-5 text-(--ink-text) sm:p-6"
      >
        <div className="space-y-3">
          <h2
            id="warranty-summary-covered-heading"
            className="text-sm font-medium text-(--ink-text)/80"
          >
            Items covered
          </h2>
          <p className="flex items-baseline gap-2 text-4xl font-bold tracking-tight tabular-nums">
            {covered}
            <span className="text-lg font-medium text-(--ink-text)/70">
              of {owned} owned
            </span>
          </p>
          <div className="flex flex-wrap gap-x-2 gap-y-1 pt-1 sm:gap-5 text-xs text-(--ink-text)/80">
            <p>
              Expired
              <span className="mt-1 block text-lg font-semibold text-(--ink-text)">
                {expired}
              </span>
            </p>
            <p>
              Missing dates
              <span className="mt-1 block text-lg font-semibold text-(--ink-text)">
                {missing}
              </span>
            </p>
          </div>
        </div>
        <div className="relative grid aspect-square w-full max-w-40 place-items-center justify-self-end">
          <svg
            viewBox="0 0 130 130"
            aria-hidden="true"
            className="absolute inset-0 size-full -rotate-90 fill-none stroke-current"
          >
            <circle
              cx="65"
              cy="65"
              r="61"
              pathLength="120"
              strokeDasharray="0.45 1.55"
              strokeWidth="5"
              opacity=".35"
            />
            <circle cx="65" cy="65" r="51" strokeWidth="9" opacity=".12" />
            <circle
              cx="65"
              cy="65"
              r="51"
              strokeWidth="9"
              strokeLinecap="round"
              pathLength="100"
              strokeDasharray={share + " 100"}
              className="text-(--ink-chart)"
              opacity={share ? 1 : 0}
            />
          </svg>
          <div className="flex flex-col items-center gap-1">
            <ShieldCheck
              className="size-6 text-(--ink-chart) sm:size-8"
              aria-hidden="true"
            />
            <span className="text-base font-semibold tabular-nums sm:text-xl">
              {owned ? Math.round(share) + "%" : "—"}
            </span>
          </div>
        </div>
      </section>
      <section
        aria-labelledby="warranty-summary-expiries-heading"
        className={cn(panel, "px-4 py-3 sm:px-5")}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-2 pb-2">
          <h2 id="warranty-summary-expiries-heading" className={heading}>
            Upcoming expiries
          </h2>
          <span className="text-xs text-zinc-400">
            Next 30 days · {expiries.filter((e) => e.remaining <= 30).length}
          </span>
        </div>
        {!expiries.length ? (
          <p className="flex min-h-28 items-center justify-center gap-2 text-sm text-zinc-400">
            <CalendarDays className="size-4" aria-hidden="true" />
            No upcoming reminders
          </p>
        ) : (
          <div className="max-h-80 divide-y divide-zinc-800 overflow-y-auto">
            {expiries
              .slice(0, expanded ? undefined : 3)
              .map(({ item, coverage, remaining }) => {
                const [day, month, year] = dateLabel(coverage.end_date).split(
                  " ",
                );
                return (
                  <button
                    type="button"
                    key={item._id + coverage.id}
                    onClick={() => select(item)}
                    className="flex min-h-14 w-full items-center gap-3 rounded-lg py-2 text-left hover:bg-zinc-800/40"
                  >
                    <span className="grid w-11 shrink-0 place-items-center rounded-lg bg-accent/10 py-1 text-xs leading-4 font-medium">
                      <span className="text-sm font-semibold">{day}</span>
                      {month}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold [overflow-wrap:anywhere]">
                        {item.payload.name + " · " + coverage.label}
                      </span>
                      <span className="block text-xs text-zinc-400 [overflow-wrap:anywhere]">
                        {item.payload.brand ||
                          categories[item.payload.category]}{" "}
                        · {year}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "shrink-0 rounded-lg px-2 py-1 text-xs font-medium tabular-nums",
                        remaining <= 30 ? "bg-warning/15" : "bg-zinc-800/50",
                      )}
                    >
                      {remaining ? days(remaining) : "Today"}
                    </span>
                    <ChevronRight
                      className="hidden size-4 shrink-0 text-zinc-400 sm:block"
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
          </div>
        )}
        {expiries.length > 3 && (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
            className={cn(button, "w-full")}
          >
            {expanded ? "Show less" : "Show all " + expiries.length}
          </button>
        )}
      </section>
    </div>
  );
}

export type Filters = { search: string; status: string; category: string };
export const reset = { search: "", status: "", category: "" };
export function Collection({
  data,
  selected,
  select,
  filters,
  change,
}: {
  data: Inventory;
  selected?: Item;
  select: (item: Item) => void;
  filters: Filters;
  change: (f: Filters) => void;
}) {
  const { search, status, category } = filters;
  const [showFilters, setShowFilters] = useState(false);
  const selectedCount = Number(Boolean(status)) + Number(Boolean(category));
  const query = search.toLowerCase().trim();
  const rows = data.rows.filter(
    (row) =>
      (!status ||
        row.status === status ||
        (status === "active" && row.status === "expiring")) &&
      (!category || row.item.payload.category === category) &&
      row.search.includes(query),
  );
  const filter =
    "min-h-11 min-w-0 rounded-xl border border-zinc-800 bg-(--surface) px-2 text-sm font-medium text-zinc-200";
  return (
    <section
      aria-labelledby="warranty-inventory-heading"
      className="min-w-0 space-y-3"
    >
      <div
        className={cn(
          "grid grid-cols-2 items-center gap-2 max-sm:grid-cols-[minmax(0,1fr)_auto]",
          !selected && "@3xl:grid-cols-[1fr_15rem_10rem_10rem]",
        )}
      >
        <h2
          className={cn(
            heading,
            "col-span-full",
            !selected && "@3xl:col-span-1",
          )}
        >
          <span id="warranty-inventory-heading">Inventory</span>{" "}
          <span className="ml-1 rounded-lg bg-zinc-800 px-2 py-1 text-xs">
            {rows.length}
          </span>
        </h2>
        <label
          className={cn(
            "relative sm:col-span-full",
            !selected && "@3xl:col-span-1",
          )}
        >
          <Search
            className="absolute top-3.5 left-3 size-4 text-zinc-400"
            aria-hidden="true"
          />
          <input
            value={search}
            onChange={(e) => change({ ...filters, search: e.target.value })}
            type="search"
            aria-label="Search warranty items"
            placeholder="Search items, serials…"
            className={cn(
              filter,
              "w-full pl-9 font-normal placeholder:text-zinc-400",
            )}
          />
        </label>
        <button
          type="button"
          aria-expanded={showFilters}
          aria-controls="warranty-inventory-filters"
          className={cn(
            filter,
            "flex items-center gap-1.5 sm:hidden",
            selectedCount && "border-accent text-accent",
          )}
          onClick={() => setShowFilters(!showFilters)}
        >
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          Filters{selectedCount ? ` (${selectedCount})` : ""}
        </button>
        <div
          id="warranty-inventory-filters"
          className={cn(
            "col-span-full grid grid-cols-2 gap-2 sm:contents",
            !showFilters && "max-sm:hidden",
          )}
        >
          <select
            aria-label="Filter status"
            className={filter}
            value={status}
            onChange={(e) => change({ ...filters, status: e.target.value })}
          >
            <option value="">All statuses</option>
            {Object.entries(statuses).map(([key, text]) => (
              <option key={key} value={key}>
                {text}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter category"
            className={filter}
            value={category}
            onChange={(e) => change({ ...filters, category: e.target.value })}
          >
            <option value="">All categories</option>
            {Object.entries(categories).map(([key, text]) => (
              <option key={key} value={key}>
                {text}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className={cn(panel, "overflow-hidden")}>
        {!rows.length ? (
          <div className="p-6 text-center text-sm text-zinc-400">
            No matching items{" "}
            <button
              type="button"
              className={button}
              onClick={() => change(reset)}
            >
              Clear filters
            </button>
          </div>
        ) : (
          <>
            {!selected && (
              <div className="hidden grid-cols-[2fr_1fr_1fr_1fr_1rem] gap-4 border-b border-zinc-800 bg-zinc-950/50 px-5 py-3 text-xs font-medium text-zinc-400 @3xl:grid">
                <span>Item</span>
                <span>Category</span>
                <span>Coverage ends</span>
                <span>Status</span>
              </div>
            )}
            <ul
              className={cn(
                "divide-y divide-zinc-800",
                selected && "max-h-[64dvh] overflow-y-auto",
              )}
            >
              {rows.map(({ item, status, coverage }) => {
                const p = item.payload;
                const active = selected?._id === item._id;
                return (
                  <li key={item._id}>
                    <button
                      type="button"
                      id={"warranty-" + item._id}
                      aria-pressed={active}
                      onClick={() => select(item)}
                      className={cn(
                        "grid w-full grid-cols-[1fr_auto] items-center gap-2 px-3 py-3.5 text-left transition-colors hover:bg-zinc-800/40 focus-visible:-outline-offset-2 aria-pressed:bg-accent/10",
                        !selected &&
                          "@3xl:grid-cols-[2fr_1fr_1fr_1fr_1rem] @3xl:gap-4 @3xl:px-5",
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <ItemIcon item={item} />
                        <span className="min-w-0">
                          <span className="line-clamp-2 text-sm font-semibold [overflow-wrap:anywhere]">
                            {p.name}
                          </span>
                          <span className="block truncate text-xs text-zinc-400">
                            {identity(p) || categories[p.category]}
                          </span>
                        </span>
                      </span>
                      {!selected && (
                        <>
                          <span className="hidden text-sm text-zinc-300 @3xl:block">
                            {categories[p.category]}
                          </span>
                          <span className="hidden items-center gap-2 text-sm text-zinc-300 tabular-nums @3xl:flex">
                            {dateLabel(coverage?.end_date)}
                            {coverage?.reminder_enabled === false && (
                              <BellOff
                                aria-label="Reminders off"
                                className="size-4"
                              />
                            )}
                          </span>
                        </>
                      )}
                      <Badge status={status} />
                      {!selected && (
                        <ChevronRight
                          className="hidden size-4 text-zinc-400 @3xl:block"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
