"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  CalendarDays,
  Camera,
  ChevronRight,
  Feather,
  Heart,
  LockKeyhole,
  MapPin,
  Moon,
  PenLine,
  RefreshCw,
  Search,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Star,
  Sun,
  Trophy,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ContentListSkeleton } from "@/components/ui/Skeletons";
import Calendar from "./Calendar";
import Landscape from "./Landscape";
import EntryDialog, { type OpenEntry } from "./EntryDialog";
import { field, moodIcons, primary, tool } from "./presentation";
import { kinds, moods, type Preview, type Entry } from "./model";
import {
  clearFilters,
  displayDate,
  filterEntries,
  localDate,
  newEntry,
  prompts,
  request,
  type Filters,
} from "./library";

const icons = {
  Daily: Sun,
  Memory: Camera,
  Reflection: Feather,
  Gratitude: Heart,
  Win: Trophy,
  Dream: Moon,
};
const colors = {
  Daily: "bg-warning/10 text-warning",
  Memory: "bg-accent/10 text-accent",
  Reflection: "bg-success/10 text-success",
  Gratitude: "bg-danger/10 text-danger",
  Win: "bg-warning/10 text-warning",
  Dream: "bg-accent/10 text-accent",
};

function Starters({
  start,
}: {
  start: (prompt: (typeof prompts)[number]) => void;
}) {
  const [offset, setOffset] = useState(0);
  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="font-serif text-2xl sm:text-3xl">A place to begin</h2>
        <button
          className={cn(tool, "w-auto gap-2 px-3 text-sm")}
          onClick={() => setOffset((i) => (i + 3) % prompts.length)}
        >
          <Shuffle size={16} />
          Shuffle
        </button>
      </div>
      <div className="space-y-3">
        {prompts.slice(offset, offset + 3).map((p) => {
          const Icon = icons[p.kind];
          return (
            <button
              key={p.text}
              onClick={() => start(p)}
              className="group flex w-full items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 text-left transition-colors hover:border-accent/50 sm:gap-5 sm:p-5"
            >
              <span
                className={cn(
                  "grid size-11 shrink-0 place-items-center rounded-full",
                  colors[p.kind],
                )}
              >
                <Icon size={21} />
              </span>
              <span className="flex-1">
                <span className="block text-xs font-medium uppercase tracking-widest text-zinc-400">
                  {p.kind}
                </span>
                <span className="mt-1 block font-serif text-lg leading-snug sm:text-xl">
                  {p.text}
                </span>
              </span>
              <ArrowUpRight
                size={19}
                className="shrink-0 text-zinc-400 group-hover:text-accent"
              />
            </button>
          );
        })}
      </div>
    </section>
  );
}

function Row({ row, open }: { row: Preview; open: () => void }) {
  const p = row.payload;
  const Icon = p.mood ? moodIcons[p.mood] : icons[p.kind];
  return (
    <button
      onClick={open}
      className="group flex w-full items-start gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 text-left transition-colors hover:border-accent/50 sm:gap-5 sm:p-5"
    >
      <span className="flex w-10 shrink-0 flex-col items-center gap-1 text-zinc-300">
        <span className="font-serif text-3xl leading-none">
          {p.date.slice(-2)}
        </span>
        <span className="text-xs uppercase tracking-wider">
          {displayDate(p.date, { weekday: "short" })}
        </span>
      </span>
      <span className="min-w-0 flex-1 border-l border-zinc-800 pl-3 sm:pl-5">
        <span className="flex flex-wrap items-center gap-2 text-xs font-medium text-zinc-300">
          <Icon size={16} className="text-accent" />
          {p.kind}
          {p.mood && <span>· {p.mood}</span>}
          {row.hasPhoto && <Camera size={16} aria-label="Attached photo" />}
          {p.starred && (
            <Star
              size={16}
              aria-label="Starred"
              className="ml-auto fill-warning text-warning"
            />
          )}
        </span>
        <span className="mt-2 line-clamp-2 wrap-anywhere font-serif text-[1.35rem] leading-tight sm:text-2xl">
          {p.title || p.body.split("\n")[0]}
        </span>
        {(p.title || p.body.includes("\n")) && (
          <span className="mt-1.5 line-clamp-2 wrap-anywhere text-sm leading-6 text-zinc-300">
            {p.title ? p.body : p.body.slice(p.body.indexOf("\n") + 1)}
          </span>
        )}
        {(p.place || p.tags.length > 0) && (
          <span className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 wrap-anywhere text-xs text-zinc-400">
            {p.place && (
              <span>
                <MapPin size={13} className="mr-1 inline" />
                {p.place}
              </span>
            )}
            {p.tags.slice(0, 4).map((t) => (
              <span key={t}>#{t}</span>
            ))}
            {p.tags.length > 4 && <span>+{p.tags.length - 4}</span>}
          </span>
        )}
      </span>
    </button>
  );
}

export default function AdminView() {
  const [today, setToday] = useState(() => localDate(new Date()));
  const [month, setMonth] = useState(today.slice(0, 7));
  const [rows, setRows] = useState<Preview[]>();
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [notice, setNotice] = useState("");
  const [target, setTarget] = useState<OpenEntry>();
  const [filters, setFilters] = useState(clearFilters);
  const [more, setMore] = useState(false);
  const [calendar, setCalendar] = useState(false);
  const [limit, setLimit] = useState(25);
  useEffect(() => {
    const c = new AbortController();
    request<Preview[]>("?module_type=journal_entry&view=timeline", {
      signal: c.signal,
    })
      .then((data) => {
        if (!c.signal.aborted) {
          setRows(data);
          setError("");
        }
      })
      .catch(() => {
        if (!c.signal.aborted) setError("Couldn’t load your journal.");
      });
    return () => c.abort();
  }, [reload]);
  useEffect(() => {
    const id = setInterval(() => setToday(localDate(new Date())), 30000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(""), 3000);
    return () => clearTimeout(id);
  }, [notice]);
  function update(values: Partial<Filters>) {
    setFilters((f) => ({ ...f, ...values }));
    setLimit(25);
  }
  function selectDay(day: string) {
    update({ ...clearFilters, day });
    if (day) setMonth(day.slice(0, 7));
    setCalendar(false);
  }
  function create(prompt?: (typeof prompts)[number]) {
    setTarget({
      initial: newEntry(filters.day || localDate(new Date()), prompt),
    });
  }
  function changed(message: string, entry?: Entry) {
    setTarget(undefined);
    setNotice(message);
    if (entry) {
      setMonth(entry.date.slice(0, 7));
      if (target && "initial" in target)
        update({ ...clearFilters, day: filters.day ? entry.date : "" });
    }
    setReload((n) => n + 1);
  }
  const matches = useMemo(
    () => filterEntries(rows ?? [], filters),
    [rows, filters],
  );
  const tags = useMemo(
    () => [...new Set(rows?.flatMap((r) => r.payload.tags))].sort(),
    [rows],
  );
  const active = [
    filters.kind,
    filters.tag,
    filters.mood,
    filters.photos,
  ].filter(Boolean).length;
  const filtered = !!(
    active ||
    filters.day ||
    filters.starred ||
    filters.search
  );
  const anniversary =
    rows?.filter(
      (r) =>
        r.payload.date < today && r.payload.date.slice(5) === today.slice(5),
    ) ?? [];
  const prompt =
    prompts[Math.floor(new Date(today).getTime() / 86400000) % prompts.length];

  return (
    <div className="@container [html.light_&_.text-accent]:text-[color:color-mix(in_srgb,var(--accent)_65%,var(--zinc-50))] pb-6 [&_button:enabled]:cursor-pointer">
      <header className="relative isolate flex min-h-48 items-center overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-900 sm:min-h-56">
        <Landscape />
        <div className="absolute inset-0 bg-linear-to-r from-zinc-900 via-zinc-900/70 to-transparent sm:via-zinc-900/10" />
        <div className="relative px-5 py-6 sm:px-9">
          <div className="flex items-center gap-3">
            <h1 className="font-serif text-5xl leading-none sm:text-6xl">
              Journal
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-400/30 bg-zinc-900/50 px-2.5 py-1 text-xs text-zinc-200">
              <LockKeyhole size={12} />
              <span className="@max-[30rem]:sr-only">Private</span>
            </span>
          </div>
          <p
            suppressHydrationWarning
            className="mt-2 text-sm text-zinc-200 sm:text-base"
          >
            {displayDate(today, { dateStyle: "full" })}
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button className={primary} onClick={() => create()}>
              <PenLine size={17} />
              {filters.day && filters.day !== today
                ? "Write for " +
                  displayDate(filters.day, { month: "short", day: "numeric" })
                : "New entry"}
            </button>
            {rows && (
              <button
                type="button"
                aria-label="Calendar"
                aria-expanded={calendar}
                aria-controls="journal-calendar-panel"
                onClick={() => setCalendar(!calendar)}
                className={cn(
                  tool,
                  "border border-zinc-400/30 bg-zinc-900/80 text-zinc-100 @min-[50rem]:hidden",
                  calendar && "border-accent text-accent",
                )}
              >
                <CalendarDays size={19} />
              </button>
            )}
          </div>
        </div>
      </header>
      <div role="status" className="sr-only">
        {notice}
      </div>
      {notice && (
        <div
          aria-hidden
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-zinc-700 bg-zinc-900 px-5 py-3 text-sm shadow-lg"
        >
          {notice}
        </div>
      )}
      {error && (
        <div role="alert" className="mt-5 flex items-center gap-3 text-danger">
          {error}
          <button
            className="inline-flex min-h-11 items-center gap-1 underline"
            onClick={() => {
              setError("");
              setReload((n) => n + 1);
            }}
          >
            <RefreshCw size={15} />
            Try again
          </button>
        </div>
      )}
      {!rows ? (
        !error && (
          <div className="mt-6">
            <ContentListSkeleton length={4} />
          </div>
        )
      ) : (
        <div className="mt-5 grid items-start gap-6 @min-[50rem]:grid-cols-[minmax(0,1fr)_19rem] @min-[66rem]:grid-cols-[minmax(0,1fr)_22rem] sm:mt-7">
          <aside
            id="journal-calendar-panel"
            className={cn(
              "space-y-4 @min-[50rem]:col-start-2 @min-[50rem]:row-start-1 @min-[50rem]:block",
              !calendar && "hidden",
            )}
          >
            <Calendar
              rows={rows}
              today={today}
              month={month}
              day={filters.day}
              showMonth={setMonth}
              selectDay={selectDay}
            />
            {rows.length > 0 && (
              <div className="hidden space-y-4 @min-[50rem]:block">
                <button
                  onClick={() => create(prompt)}
                  className="w-full rounded-2xl border border-accent/20 bg-accent/5 p-5 text-left hover:border-accent/50"
                >
                  <span className="flex items-center gap-2 text-sm font-medium text-accent">
                    <Sparkles size={16} />
                    Daily prompt
                    <ArrowUpRight className="ml-auto" size={16} />
                  </span>
                  <span className="mt-3 block font-serif text-xl leading-snug">
                    {prompt.text}
                  </span>
                </button>
              </div>
            )}
          </aside>
          <div className="min-w-0 @min-[50rem]:col-start-1 @min-[50rem]:row-start-1">
            {rows.length === 0 && !filters.day ? (
              <Starters start={create} />
            ) : (
              <>
                <div
                  role="group"
                  aria-label="Entry view"
                  className="flex items-center gap-4 border-b border-zinc-800 sm:gap-6"
                >
                  {[false, true].map((starred) => (
                    <button
                      key={String(starred)}
                      aria-pressed={filters.starred === starred}
                      onClick={() => update({ ...clearFilters, starred })}
                      className={cn(
                        "-mb-px flex min-h-12 items-center gap-2 border-b-2 text-sm font-semibold",
                        filters.starred === starred
                          ? "border-accent text-accent"
                          : "border-transparent text-zinc-400 hover:text-zinc-100",
                      )}
                    >
                      {starred ? (
                        <>
                          <Star size={16} />
                          Starred
                        </>
                      ) : (
                        <>
                          All entries{" "}
                          <span className="text-xs">{rows.length}</span>
                        </>
                      )}
                    </button>
                  ))}
                  {rows.length > 0 && (
                    <button
                      title="Write from a prompt"
                      aria-label="Write from a prompt"
                      className={cn(tool, "ml-auto @min-[50rem]:hidden")}
                      onClick={() => create(prompt)}
                    >
                      <Sparkles size={18} />
                    </button>
                  )}
                </div>
                <div className="mt-4 flex items-center gap-2">
                  <label className="relative min-w-0 flex-1">
                    <Search
                      aria-hidden="true"
                      size={17}
                      className="absolute left-3.5 top-3.5 text-zinc-400"
                    />
                    <input
                      type="search"
                      aria-label="Search journal"
                      placeholder="Search entries, places, tags…"
                      className={cn(
                        field,
                        "w-full bg-zinc-900/50 pl-10 placeholder:text-zinc-400",
                      )}
                      value={filters.search}
                      onChange={(e) => update({ search: e.target.value })}
                    />
                  </label>
                  <button
                    type="button"
                    aria-label={
                      active ? `Filters (${active} active)` : "Filters"
                    }
                    aria-expanded={more}
                    aria-controls={more ? "journal-filters-panel" : undefined}
                    onClick={() => setMore(!more)}
                    className={cn(
                      field,
                      "flex items-center justify-center gap-2 bg-zinc-900/50 hover:border-zinc-500",
                      (active || more) && "border-accent text-accent",
                    )}
                  >
                    <SlidersHorizontal size={17} />
                    <span className="hidden sm:inline">Filters</span>
                    {active || null}
                  </button>
                </div>
                {more && (
                  <div
                    id="journal-filters-panel"
                    className="mt-3 grid grid-cols-2 items-center gap-2 @min-[57rem]:grid-cols-4"
                  >
                    {(["kind", "mood", "tag"] as const).map((key) => (
                      <select
                        key={key}
                        aria-label={"Filter by " + key}
                        value={filters[key]}
                        className={field}
                        onChange={(e) => update({ [key]: e.target.value })}
                      >
                        <option value="">
                          {key === "kind"
                            ? "All types"
                            : key === "mood"
                              ? "All moods"
                              : "All tags"}
                        </option>
                        {(key === "kind"
                          ? kinds
                          : key === "mood"
                            ? moods
                            : tags
                        ).map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    ))}
                    <label className="flex min-h-11 items-center gap-2 pl-2 text-sm">
                      <input
                        type="checkbox"
                        checked={filters.photos}
                        onChange={(e) => update({ photos: e.target.checked })}
                        className="size-4 accent-accent"
                      />
                      With photo
                    </label>
                  </div>
                )}
                {filtered ? (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 text-sm text-zinc-300">
                    <span role="status">
                      {filters.day && displayDate(filters.day) + " · "}
                      {matches.length}{" "}
                      {matches.length === 1 ? "entry" : "entries"}
                    </span>
                    <button
                      className="flex min-h-11 items-center gap-1 text-accent"
                      onClick={() => update(clearFilters)}
                    >
                      <X size={14} />
                      Clear all
                    </button>
                  </div>
                ) : (
                  rows.length > 1 && (
                    <button
                      className="mt-3 flex min-h-11 w-full items-center gap-2 rounded-xl bg-accent/10 px-4 text-left text-sm text-accent hover:bg-accent/15"
                      onClick={() => {
                        const pool = anniversary.length ? anniversary : rows;
                        setTarget({
                          id: pool[Math.floor(Math.random() * pool.length)]._id,
                        });
                      }}
                    >
                      <Shuffle size={16} />
                      {anniversary.length
                        ? "On this day in years past"
                        : "Revisit a random entry"}
                      <ChevronRight size={16} className="ml-auto" />
                    </button>
                  )
                )}
                {!matches.length && (
                  <div className="py-12 text-center">
                    <Feather size={28} className="mx-auto mb-4 text-accent" />
                    <h2 className="font-serif text-2xl">
                      {filters.day &&
                      !active &&
                      !filters.search &&
                      !filters.starred
                        ? "A blank page for this day"
                        : filters.starred &&
                            !active &&
                            !filters.search &&
                            !filters.day
                          ? "No starred entries yet"
                          : "No matching entries"}
                    </h2>
                    {filters.day ? (
                      <button
                        className={cn(primary, "mt-5")}
                        onClick={() => create()}
                      >
                        Write for{" "}
                        {displayDate(filters.day, {
                          month: "short",
                          day: "numeric",
                        })}
                      </button>
                    ) : (
                      <p className="mt-2 text-sm text-zinc-400">
                        {filters.starred && !active && !filters.search
                          ? "Open an entry and tap the star to keep it here."
                          : "Try another search or clear your filters."}
                      </p>
                    )}
                  </div>
                )}
                {matches.slice(0, limit).map((r, i) => (
                  <div key={r._id} className="mt-3">
                    {matches[i - 1]?.payload.date.slice(0, 7) !==
                      r.payload.date.slice(0, 7) && (
                      <h2 className="mb-3 mt-5 font-serif text-2xl">
                        {displayDate(r.payload.date, {
                          month: "long",
                          year: "numeric",
                        })}
                      </h2>
                    )}
                    <Row row={r} open={() => setTarget({ id: r._id })} />
                  </div>
                ))}
                {matches.length > limit && (
                  <button
                    className="mt-3 min-h-11 w-full text-sm text-accent hover:underline"
                    onClick={() => setLimit((l) => l + 25)}
                  >
                    Show more entries
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}
      {target && (
        <EntryDialog
          target={target}
          close={() => setTarget(undefined)}
          changed={changed}
        />
      )}
    </div>
  );
}
