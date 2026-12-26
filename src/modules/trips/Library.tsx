"use client";
import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  History,
  MapPin,
  Plane,
  Plus,
  Search,
  Luggage,
  Ticket,
  Route,
  CheckCircle2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  countdown,
  essentialItems,
  duration,
  phase,
  range,
  stats,
  templates,
  type RecordTrip,
  type Template,
  type Trip,
} from "./model";
import { Action, Cover, Hint, input, panel } from "./ui";

function Starters({ create }: { create: (t: Template) => void }) {
  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">
          Start with a template
        </h2>
        <p className="mt-1 text-sm text-zinc-400">
          Pick a style of trip for an editable itinerary and packing list.
        </p>
      </div>
      <div className="grid gap-4 @2xl:grid-cols-3">
        {templates.map((t) => (
          <button
            key={t.cover}
            onClick={() => create(t)}
            className={cn(
              panel,
              "group flex cursor-pointer items-center text-left transition-colors hover:border-zinc-500 @2xl:block",
            )}
          >
            <div className="relative h-24 w-24 shrink-0 overflow-hidden @2xl:h-auto @2xl:w-full @2xl:aspect-[2.45]">
              <Cover small cover={t.cover} priority />
            </div>
            <div className="flex flex-1 items-center justify-between gap-2 p-4 @4xl:p-5">
              <div>
                <h3 className="font-semibold tracking-tight @4xl:text-lg">
                  {t.title}
                </h3>
                <p className="mt-1 text-xs text-zinc-400 @4xl:text-sm">
                  {t.plans.length} activities ·{" "}
                  {essentialItems.length + t.gear.length} items
                </p>
              </div>
              <ArrowUpRight
                size={19}
                className="shrink-0 text-zinc-400 group-hover:text-accent"
              />
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
function Hero({
  trip,
  today,
  onClick,
}: {
  trip?: Trip;
  today: string;
  onClick: () => void;
}) {
  const summary = trip && stats(trip);
  const reservationCount =
    summary?.bookings.filter((b) => b.status !== "Cancelled").length ?? 0;
  return (
    <section className="relative isolate flex min-h-80 items-end overflow-hidden rounded-3xl border border-zinc-800 @2xl:min-h-[345px] @2xl:items-center @6xl:min-h-[400px]">
      <Cover cover={trip?.cover ?? "alpine"} priority />
      <div className="absolute inset-0 bg-linear-to-t from-zinc-950 via-zinc-950/65 to-transparent @2xl:bg-linear-to-r @2xl:from-zinc-950/95 @2xl:via-zinc-950/55 @2xl:to-transparent" />
      <div className="relative min-w-0 p-6 pt-24 @2xl:max-w-[75%] @2xl:p-10 @6xl:p-14">
        <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[.17em] text-zinc-100">
          <Plane size={17} />
          {trip
            ? (trip.start <= today ? "On the road" : "Up next") +
              " · " +
              countdown(trip, today)
            : "Travel planner"}
        </p>
        <h2 className="text-4xl font-semibold leading-[1.08] tracking-[-.045em] text-zinc-50 @2xl:text-5xl @6xl:text-6xl">
          {trip?.title ?? "Where to next?"}
        </h2>
        {trip && summary ? (
          <>
            <p className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-medium text-zinc-100">
              {trip.title !== trip.destination && (
                <span className="flex items-center gap-2">
                  <MapPin size={16} className="shrink-0" />
                  {trip.destination}
                </span>
              )}
              <span className="flex items-center gap-2">
                <CalendarDays size={16} />
                {range(trip)}
              </span>
            </p>
            <p className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-zinc-200">
              <span className="flex items-center gap-2">
                <Ticket size={16} />
                {reservationCount}{" "}
                {reservationCount === 1 ? "booking" : "bookings"}
              </span>
              <span className="flex items-center gap-2">
                <Luggage size={16} />
                {summary.items.length
                  ? `${summary.packed}/${summary.items.length} packed`
                  : "Nothing packed"}
              </span>
            </p>
          </>
        ) : (
          <p className="mt-3 max-w-sm text-base leading-relaxed text-zinc-100">
            Build a day-by-day plan, save bookings and keep your packing list
            and budget together.
          </p>
        )}
        <Action className="mt-6 px-5" onClick={onClick}>
          {trip ? "Open trip" : "Plan a trip"} <ArrowRight size={17} />
        </Action>
      </div>
    </section>
  );
}
function Card({
  t,
  today,
  open,
}: {
  t: Trip;
  today: string;
  open: () => void;
}) {
  const days = duration(t);
  return (
    <button
      onClick={open}
      className={cn(
        panel,
        "group flex cursor-pointer flex-col text-left hover:border-zinc-500",
      )}
    >
      <div className="relative aspect-[2.6] w-full overflow-hidden">
        <Cover small cover={t.cover} />
        <span className="absolute top-3 left-3 rounded-full bg-zinc-950/90 px-3 py-1.5 text-xs font-medium">
          {countdown(t, today)}
        </span>
      </div>
      <div className="w-full p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-lg font-semibold tracking-tight">{t.title}</h3>
          <ArrowUpRight size={18} className="shrink-0 text-zinc-400" />
        </div>
        {t.title !== t.destination && (
          <p className="mt-1 flex items-center gap-1.5 text-sm text-zinc-300">
            <MapPin size={15} className="shrink-0" />
            {t.destination}
          </p>
        )}
        <p className="mt-4 border-t border-zinc-800 pt-3 text-sm text-zinc-400">
          {range(t)} · {days} {days === 1 ? "day" : "days"}
        </p>
      </div>
    </button>
  );
}
export function Library({
  records,
  open,
  create,
  today,
}: {
  records: RecordTrip[];
  open: (id: string) => void;
  create: (template?: Template) => void;
  today: string;
}) {
  const [filter, setFilter] = useState("All trips");
  const [query, setQuery] = useState("");
  const trimmedQuery = query.trim().toLowerCase();
  const hasQuery = trimmedQuery.length > 0;
  const sorted = [...records].sort((a, b) =>
    a.payload.start.localeCompare(b.payload.start),
  );
  const past = sorted.filter((r) => r.payload.end < today).reverse();
  const active = sorted.filter((r) => r.payload.end >= today);
  const featured = active[0];
  const results = [...active, ...past].filter(
    ({ payload: t }) =>
      (filter === "All trips" || phase(t, today) === filter) &&
      (!hasQuery ||
        [t.title, t.destination, t.companions, t.start, t.end]
          .join(" ")
          .toLowerCase()
          .includes(trimmedQuery)),
  );
  const destinations = new Set(
    results.map((r) => r.payload.destination.toLowerCase()),
  ).size;
  const tripDays = results.reduce((a, t) => a + duration(t.payload), 0);
  const showHero = filter === "All trips" && !hasQuery && featured;
  const cards = showHero ? results.slice(1) : results;
  return (
    <div className="space-y-7 @4xl:space-y-9">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold @2xl:text-4xl">Trips</h1>
        <Action onClick={() => create()}>
          <Plus size={17} />
          New trip
        </Action>
      </header>
      {!records.length ? (
        <>
          <Hero today={today} onClick={() => create()} />
          <Starters create={create} />
          <button
            onClick={() => create()}
            className="flex w-full cursor-pointer items-center gap-3 border-t border-zinc-800 py-4 text-left text-sm text-zinc-300 hover:text-zinc-50"
          >
            <History size={20} />
            <span className="flex-1">
              Already back? Add a past trip to your travel history.
            </span>
            <ArrowRight size={18} />
          </button>
        </>
      ) : (
        <>
          <section
            aria-label="Search and filter trips"
            className="flex flex-wrap items-center justify-between gap-3"
          >
            <div
              className="flex max-w-full flex-wrap items-center gap-1"
              role="group"
              aria-label="Filter trips"
            >
              {["All trips", "Upcoming", "In progress", "History"].map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={filter === f}
                  onClick={() => setFilter(f)}
                  className={cn(
                    "flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-2 text-sm font-medium @lg:px-4",
                    filter === f
                      ? "bg-zinc-800 text-zinc-50"
                      : "text-zinc-400 hover:text-zinc-50",
                  )}
                >
                  {f === "History" && (
                    <History
                      aria-hidden="true"
                      className="hidden @lg:block"
                      size={16}
                    />
                  )}
                  {f}
                </button>
              ))}
            </div>
            <label className="relative w-full @3xl:w-64">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-3.5 text-zinc-400"
                size={17}
              />
              <input
                aria-label="Search trips"
                type="search"
                placeholder="Search trips"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className={cn(input, "pl-10")}
              />
            </label>
          </section>
          {(hasQuery || filter !== "All trips") && (
            <p
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className="sr-only"
            >
              {results.length === 1
                ? "1 trip found"
                : `${results.length} trips found`}
            </p>
          )}
          {showHero && (
            <Hero
              today={today}
              trip={featured.payload}
              onClick={() => open(featured._id)}
            />
          )}
          {filter === "History" && results.length > 0 && (
            <section
              aria-label="Completed trip summary"
              className={cn(
                panel,
                "flex flex-wrap gap-6 p-5 text-sm font-medium text-zinc-200",
              )}
            >
              <span className="flex items-center gap-2">
                <CheckCircle2 aria-hidden="true" size={18} />
                {results.length} completed
              </span>
              <span className="flex items-center gap-2">
                <Route aria-hidden="true" size={18} />
                {destinations}{" "}
                {destinations === 1 ? "destination" : "destinations"}
              </span>
              <span className="flex items-center gap-2">
                <CalendarDays aria-hidden="true" size={18} />
                {tripDays} {tripDays === 1 ? "trip day" : "trip days"}
              </span>
            </section>
          )}
          {!!cards.length && (
            <section className="space-y-4">
              {showHero && (
                <h2 className="text-xl font-semibold">More trips</h2>
              )}
              <div className="grid gap-5 @xl:grid-cols-2 @4xl:grid-cols-3 @7xl:grid-cols-4">
                {cards.map((r) => (
                  <Card
                    key={r._id}
                    t={r.payload}
                    today={today}
                    open={() => open(r._id)}
                  />
                ))}
              </div>
            </section>
          )}
          {!results.length && (
            <Hint>
              {hasQuery
                ? "No trips match your search."
                : filter === "History"
                  ? "Finished trips appear here automatically. You can also add past dates."
                  : "No trips in this view."}
            </Hint>
          )}
          {filter === "All trips" && !hasQuery && <Starters create={create} />}
        </>
      )}
    </div>
  );
}
