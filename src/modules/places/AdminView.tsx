"use client";

import { useEffect, useId, useState } from "react";
import {
  Compass,
  Heart,
  MapPinCheck,
  Plus,
  Search,
  Shuffle,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { AdminModuleSkeleton } from "@/components/ui/Skeletons";
import { cn } from "@/lib/utils";
import {
  categories,
  categoryKeys,
  inView,
  matches,
  normalize,
  order,
  type Category,
  type Entry,
  type Place,
  type View,
} from "./model";
import { Collection, Starters, field, primary, secondary } from "./collection";
import PlaceDialog, { type Panel } from "./PlaceDialog";

const tabs = [
  { id: "explore", icon: Compass, label: "To explore" },
  { id: "visited", icon: MapPinCheck, label: "Visited" },
  { id: "favourites", icon: Heart, label: "Favourites" },
] as const;

const emptyFilters = {
  query: "",
  city: "",
  category: "",
  tag: "",
  sort: "default",
};

function options(values: string[]) {
  return [
    ...new Map(values.filter(Boolean).map((v) => [normalize(v), v])).values(),
  ].sort((a, b) => a.localeCompare(b));
}

export default function PlacesAdmin() {
  const filtersPanelId = useId();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [view, setView] = useState<View>("explore");
  const [filters, setFilters] = useState(emptyFilters);
  const [expanded, setExpanded] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const ac = new AbortController();
    fetch("/api/content?module_type=place", { signal: ac.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error();
        const { data } = await r.json();
        if (!Array.isArray(data)) throw new Error();
        if (ac.signal.aborted) return;
        setEntries(data);
        if (data.length && data.every((d) => d.payload.visits.length))
          setView("visited");
      })
      .catch(() => {
        if (!ac.signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });
    return () => ac.abort();
  }, [retry]);

  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(""), 3500);
    return () => clearTimeout(timeout);
  }, [notice]);

  if (loading) return <AdminModuleSkeleton />;
  if (failed)
    return (
      <section className="space-y-4 p-6">
        <h1 className="text-3xl font-semibold">Places</h1>
        <p role="alert">
          Couldn’t load your places. Check your connection and try again.
        </p>
        <button
          className={secondary}
          onClick={() => {
            setFailed(false);
            setLoading(true);
            setRetry(retry + 1);
          }}
        >
          Try again
        </button>
      </section>
    );

  const cities = options(entries.map((e) => e.payload.city));
  const tags = options(entries.flatMap((e) => e.payload.tags));
  const active = entries.filter((e) => inView(e.payload, view));
  const filtered = active
    .filter(
      ({ payload: p }) =>
        (!filters.category || p.category === filters.category) &&
        matches(p, filters.query, filters.city, filters.tag),
    )
    .sort(order(view, filters.sort));
  const groups = categoryKeys
    .map((category) => ({
      category,
      rows: filtered.filter((e) => e.payload.category === category),
    }))
    .filter((group) => group.rows.length);
  const filterCount = [
    filters.city,
    filters.category,
    filters.tag,
    filters.sort !== "default",
  ].filter(Boolean).length;
  function show(next: Panel | null) {
    setError("");
    setNotice("");
    setPanel(next);
  }
  function add(category: Category) {
    show({ mode: "add", category });
  }
  function open(entry: Entry, log = false) {
    show({ entry, mode: log ? "log" : "detail" });
  }
  function switchView(next: View) {
    setView(next);
    setFilters(emptyFilters);
    setExpanded(false);
    setError("");
  }
  async function write(payload: Place | null, entry?: Entry, quick = false) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(
        entry ? "/api/content/" + entry._id : "/api/content",
        {
          method: !payload ? "DELETE" : entry ? "PUT" : "POST",
          headers: {
            "Content-Type": "application/json",
            ...(entry ? { "If-Match": entry.version } : {}),
          },
          body: payload
            ? JSON.stringify({
                module_type: "place",
                payload,
                is_public: false,
              })
            : undefined,
        },
      );
      const { data, error: message } = await response.json();
      if (!response.ok)
        throw new Error(
          message || "Couldn’t save your changes. Please try again.",
        );
      if (!payload) {
        setEntries((list) => list.filter((e) => e._id !== entry?._id));
        setNotice("Place deleted");
      } else {
        const saved = entry
          ? { ...entry, payload, version: data.version }
          : data;
        setEntries((list) =>
          entry
            ? list.map((e) => (e._id === entry._id ? saved : e))
            : [saved, ...list],
        );
        if (!quick) {
          const next = inView(payload, view)
            ? view
            : payload.visits.length
              ? "visited"
              : "explore";
          if (
            next !== view ||
            !entry ||
            !filtered.some((e) => e._id === entry._id) ||
            !matches(payload, filters.query, filters.city, filters.tag) ||
            (filters.category && filters.category !== payload.category)
          )
            switchView(next);
          setNotice(
            panel?.mode === "log"
              ? "Visit saved"
              : entry
                ? "Changes saved"
                : "Place saved",
          );
        } else if (view === "favourites") setNotice("Removed from favourites");
      }
      if (!quick) setPanel(null);
    } catch (e) {
      setError(
        e instanceof Error &&
          !(e instanceof TypeError) &&
          !(e instanceof SyntaxError)
          ? e.message
          : "Couldn’t save changes. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  function toggle(entry: Entry) {
    const p = entry.payload;
    void write(
      {
        ...p,
        ...(p.visits.length
          ? { favourite: !p.favourite }
          : { priority: !p.priority }),
      },
      entry,
      true,
    );
  }
  function select(
    key: "category" | "city" | "tag" | "sort",
    label: string,
    items: Record<string, string>,
  ) {
    return (
      <select
        aria-label={label}
        className={field}
        value={filters[key]}
        onChange={(e) => setFilters({ ...filters, [key]: e.target.value })}
      >
        {key !== "sort" && <option value="">{label}</option>}
        {Object.entries(items).map(([id, text]) => (
          <option value={id} key={id}>
            {text}
          </option>
        ))}
      </select>
    );
  }
  return (
    <div className="@container mx-auto pt-3 pb-10">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold @lg:text-4xl">Places</h1>
          <p className="mt-1 hidden text-sm text-zinc-300 @lg:block">
            {entries.length
              ? `${entries.length} saved ${entries.length === 1 ? "place" : "places"}${cities.length ? " · " + cities.length + (cities.length === 1 ? " city or area" : " cities and areas") : ""}`
              : "Your personal guide to spots worth a visit."}
          </p>
        </div>
        <button
          disabled={busy}
          onClick={() => add((filters.category || "restaurants") as Category)}
          className={primary}
        >
          <Plus size={18} />
          Add place
        </button>
      </header>
      <nav
        aria-label="Places"
        className="mt-5 mb-6 flex items-stretch gap-1 border-b border-zinc-800 @lg:mt-6 @lg:gap-6"
      >
        {tabs.map(({ id, label, icon: Icon }) => {
          const count = entries.filter((e) => inView(e.payload, id)).length;
          return (
            <button
              key={id}
              aria-label={entries.length ? `${label} ${count}` : label}
              aria-pressed={view === id}
              onClick={() => switchView(id)}
              className={cn(
                "-mb-px flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1.5 border-b-2 px-1 pb-3 text-xs font-semibold transition @lg:flex-none @lg:flex-row @lg:gap-2 @lg:px-2 @lg:pb-2 @lg:text-sm",
                view === id
                  ? "border-accent text-accent"
                  : "border-transparent text-zinc-300 hover:text-zinc-50",
              )}
            >
              <Icon size={19} />
              <span>{label}</span>
              {entries.length > 0 && (
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-xs tabular-nums",
                    view === id ? "bg-accent/10" : "bg-zinc-900",
                  )}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>
      {!panel && error && (
        <p role="alert" className="mb-4 text-sm text-danger">
          {error}
        </p>
      )}
      {notice && (
        <div
          role="status"
          className="pointer-events-none fixed inset-x-0 bottom-8 z-50 mx-auto w-fit rounded-full bg-zinc-50 px-5 py-3 text-sm font-medium text-zinc-950 shadow-lg"
        >
          {notice}
        </div>
      )}
      {!active.length ? (
        <Starters view={view} add={add} />
      ) : (
        <>
          <div className="mb-7 space-y-3">
            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1">
                <Search
                  size={18}
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-zinc-400"
                />
                <input
                  aria-label="Search places"
                  type="search"
                  placeholder="Search places…"
                  className={cn(field, "pl-10")}
                  value={filters.query}
                  onChange={(e) =>
                    setFilters({ ...filters, query: e.target.value })
                  }
                />
              </div>
              <button
                className={cn(
                  secondary,
                  expanded && "border-accent text-accent",
                )}
                aria-label={
                  filterCount > 0
                    ? `Filters (${filterCount} active)`
                    : "Filters"
                }
                aria-expanded={expanded}
                aria-controls={filtersPanelId}
                onClick={() => setExpanded(!expanded)}
              >
                <SlidersHorizontal size={17} />
                <span className="hidden @lg:inline">Filters</span>
                {filterCount > 0 && <span>{filterCount}</span>}
              </button>
              <button
                className={secondary}
                title="Pick a random place from these results"
                aria-label="Pick for me"
                disabled={!filtered.length || busy}
                onClick={() =>
                  open(filtered[Math.floor(Math.random() * filtered.length)])
                }
              >
                <Shuffle size={17} />
                <span className="hidden @lg:inline">Pick for me</span>
              </button>
            </div>
            {expanded && (
              <div
                id={filtersPanelId}
                className="grid grid-cols-1 gap-2 @sm:grid-cols-2 @3xl:grid-cols-4"
              >
                {select("category", "All categories", categories)}
                {select(
                  "city",
                  "All cities",
                  Object.fromEntries(cities.map((c) => [c, c])),
                )}
                {select(
                  "tag",
                  "All tags",
                  Object.fromEntries(tags.map((t) => [t, t])),
                )}
                {select("sort", "Sort by", {
                  default: view === "explore" ? "Pinned first" : "Last visited",
                  recent: "Recently added",
                  name: "Name A–Z",
                  ...(view === "explore"
                    ? {}
                    : { rating: "Top rated", visits: "Most visited" }),
                })}
              </div>
            )}
            {(filterCount > 0 || filters.query) && (
              <div className="flex items-center justify-between gap-2 text-sm text-zinc-300">
                <span role="status">
                  {filtered.length} of {active.length} places
                </span>
                <button
                  onClick={() => setFilters(emptyFilters)}
                  className="flex min-h-11 items-center gap-1 text-accent"
                >
                  <X size={15} />
                  Clear filters
                </button>
              </div>
            )}
          </div>
          {!filtered.length && (
            <p className="py-10 text-center text-zinc-300">
              No places match these filters.
            </p>
          )}
          <div
            className={cn(
              "grid items-start gap-5",
              groups.length > 1 && "@2xl:grid-cols-2",
              groups.length > 2 && "@5xl:grid-cols-3",
              groups.length > 3 && "@7xl:grid-cols-4",
            )}
          >
            {groups.map(({ category, rows }) => (
              <Collection
                key={category}
                entries={rows}
                category={category}
                compact={groups.length > 1}
                showAll={() => {
                  setFilters({ ...filters, category });
                  setExpanded(true);
                  document.querySelector("main")?.scrollTo({ top: 0 });
                }}
                add={add}
                open={open}
                busy={busy}
                toggle={toggle}
              />
            ))}
          </div>
        </>
      )}
      {panel && (
        <PlaceDialog
          panel={panel}
          view={view}
          cities={cities}
          busy={busy}
          error={error}
          close={() => show(null)}
          save={(payload) =>
            write(payload, panel.mode === "add" ? undefined : panel.entry)
          }
        />
      )}
    </div>
  );
}
