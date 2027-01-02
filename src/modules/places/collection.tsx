"use client";

import { useId } from "react";
import Image from "next/image";
import {
  Bookmark,
  CheckCheck,
  Coffee,
  Compass,
  FerrisWheel,
  Heart,
  Hotel,
  Landmark,
  MapPin,
  Navigation,
  Plus,
  ShoppingBag,
  Star,
  Trees,
  Utensils,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  categories,
  categoryKeys,
  latest,
  mapLink,
  type Category,
  type Entry,
  type View,
} from "./model";

const icons = {
  restaurants: Utensils,
  cafes: Coffee,
  nature: Trees,
  culture: Landmark,
  destinations: Compass,
  stays: Hotel,
  shopping: ShoppingBag,
  activities: FerrisWheel,
  other: MapPin,
};
export const primary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-zinc-50 px-4 text-sm font-semibold text-zinc-950 transition hover:bg-zinc-200 disabled:opacity-50";
export const secondary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-3 text-sm font-medium text-zinc-100 transition hover:border-zinc-600 disabled:opacity-50";
export const iconButton =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-zinc-300 hover:text-zinc-50 hover:bg-zinc-800 disabled:opacity-50";
export const field =
  "min-h-11 w-full min-w-0 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-base text-zinc-50 placeholder:text-zinc-400 sm:text-sm";

export function Cover({
  category,
  className,
}: {
  category: Category;
  className?: string;
}) {
  return (
    <div className={cn("relative overflow-hidden", className)}>
      <Image
        unoptimized
        fill
        alt=""
        src={`/places/${category}.webp`}
        className="object-cover motion-safe:transition-transform motion-safe:duration-500 group-hover:scale-105"
      />
    </div>
  );
}

export function Starters({
  view,
  add,
}: {
  view: View;
  add: (category: Category) => void;
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className="text-xl font-semibold tracking-tight">
        {view === "explore"
          ? "Where do you want to go?"
          : view === "visited"
            ? "Where have you been?"
            : "Where would you go back?"}
      </h2>
      <p className="mt-1 mb-5 text-sm leading-relaxed text-zinc-300">
        {view === "explore"
          ? "Choose a category to save a place for later."
          : view === "visited"
            ? "Choose a category to record a visit, or log one from To explore."
            : "Tap the heart on a visited place or add a favourite below."}
      </p>
      <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-3 @2xl:gap-5">
        {categoryKeys.map((category) => {
          const Icon = icons[category];
          return (
            <button
              key={category}
              onClick={() => add(category)}
              className="group overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 text-left shadow-sm transition hover:border-accent/70 focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Cover
                category={category}
                className="h-[clamp(5rem,22cqw,9rem)] @2xl:h-[clamp(6.75rem,12cqw,12rem)]"
              />
              <span className="flex min-h-14 items-center gap-2 px-3 py-2 text-sm font-semibold @2xl:gap-3 @2xl:px-4 @2xl:text-base">
                <Icon
                  aria-hidden
                  className="hidden size-5 shrink-0 text-zinc-300 @lg:block"
                />
                {categories[category]}
                <Plus
                  aria-hidden
                  className="ml-auto size-4 shrink-0 text-zinc-400 group-hover:text-accent @lg:size-5"
                />
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function formatDay(date: string) {
  return date
    ? new Date(date + "T12:00:00").toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "Date unknown";
}

type Actions = {
  open: (entry: Entry, log?: boolean) => void;
  toggle: (entry: Entry) => void;
  busy: boolean;
};

function PlaceRow({ entry, open, toggle, busy }: Actions & { entry: Entry }) {
  const p = entry.payload;
  const visited = !!p.visits.length;
  const marked = visited ? p.favourite : p.priority;
  const Mark = visited ? Heart : Bookmark;
  const action = visited
    ? marked
      ? "Unfavourite"
      : "Favourite"
    : marked
      ? "Unpin"
      : "Pin";
  const date = latest(p);
  return (
    <article className="group flex min-w-0 flex-col rounded-2xl border border-zinc-800 bg-zinc-900 p-4 transition hover:border-zinc-600">
      <div className="flex flex-1 items-start gap-1">
        <button
          onClick={() => open(entry)}
          className="min-w-0 flex-1 text-left [overflow-wrap:anywhere]"
        >
          <h3 className="text-lg leading-snug font-semibold tracking-tight group-hover:text-accent">
            {p.name}
          </h3>
          {(p.city || p.address) && (
            <div className="mt-1 flex items-center gap-1.5 text-sm text-zinc-300">
              <MapPin size={14} className="shrink-0" />
              <span className="line-clamp-1">
                {[p.address, p.city].filter(Boolean).join(", ")}
              </span>
            </div>
          )}
          {p.notes && (
            <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-zinc-300">
              {p.notes}
            </p>
          )}
          {p.tags.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {p.tags.slice(0, 3).map((t) => (
                <span
                  className="max-w-full truncate rounded-md bg-zinc-800/70 px-2 py-1 text-xs text-zinc-200"
                  key={t}
                >
                  {t}
                </span>
              ))}
              {p.tags.length > 3 && (
                <span className="text-xs text-zinc-300">
                  +{p.tags.length - 3}
                </span>
              )}
            </div>
          )}
        </button>
        <button
          className={cn(
            iconButton,
            "-mt-2 -mr-2",
            marked && (visited ? "text-danger" : "text-accent"),
          )}
          aria-label={action + " " + p.name}
          title={visited ? action : marked ? "Unpin" : "Pin to top"}
          disabled={busy}
          onClick={() => toggle(entry)}
        >
          <Mark size={20} fill={marked ? "currentColor" : "none"} />
        </button>
      </div>
      <div className="mt-4 -mb-2 flex items-center gap-2 border-t border-zinc-800 pt-1 text-xs text-zinc-300">
        {visited ? (
          <button
            onClick={() => open(entry)}
            className="flex min-h-11 flex-wrap items-center gap-2 text-left hover:text-zinc-50"
          >
            {p.rating > 0 && (
              <span className="flex items-center gap-1 font-semibold text-zinc-100">
                <Star className="text-warning" size={15} fill="currentColor" />
                <span className="sr-only">Rating </span>
                {p.rating}
                <span className="sr-only"> out of 5. </span>
              </span>
            )}
            <span>
              {p.visits.length} visit{p.visits.length !== 1 && "s"}
              {date && " · " + formatDay(date)}
            </span>
          </button>
        ) : (
          <button
            onClick={() => open(entry, true)}
            className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-accent hover:underline"
          >
            <CheckCheck size={17} />
            Log visit
          </button>
        )}
        <a
          href={mapLink(p)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={"Open map for " + p.name}
          title="Open map"
          className={cn(iconButton, "ml-auto -mr-2")}
        >
          <Navigation size={17} />
        </a>
      </div>
    </article>
  );
}

export function Collection({
  entries,
  category,
  add,
  compact,
  showAll,
  ...actions
}: Actions & {
  compact: boolean;
  showAll: () => void;
  entries: Entry[];
  category: Category;
  add: (category: Category) => void;
}) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        "min-w-0",
        compact &&
          "overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900",
      )}
    >
      {compact && <Cover category={category} className="h-28 @lg:h-36" />}
      <div
        className={cn(
          "flex items-center gap-3",
          compact ? "px-4 py-2 border-b border-zinc-800" : "mb-4",
        )}
      >
        {!compact && (
          <Cover
            category={category}
            className="h-16 w-24 shrink-0 rounded-xl @lg:h-24 @lg:w-40"
          />
        )}
        <h2
          id={headingId}
          className="text-lg font-semibold tracking-tight @lg:text-xl"
        >
          {categories[category]}{" "}
          <span className="ml-1 text-sm font-normal tabular-nums text-zinc-300">
            {entries.length}
          </span>
        </h2>
        <div className={cn("flex-1", !compact && "h-px bg-zinc-800")} />
        <button
          aria-label={"Add to " + categories[category]}
          onClick={() => add(category)}
          className={cn(iconButton, "border border-zinc-800")}
        >
          <Plus size={19} />
        </button>
      </div>
      <div
        className={
          compact
            ? "divide-y divide-zinc-800 [&>article]:rounded-none [&>article]:border-x-0 [&>article]:border-t-0 [&>article:last-child]:border-b-0 [&>article]:shadow-none"
            : "grid gap-3 @2xl:grid-cols-2 @4xl:grid-cols-3 @4xl:gap-4 @7xl:grid-cols-4"
        }
      >
        {(compact ? entries.slice(0, 3) : entries).map((entry) => (
          <PlaceRow key={entry._id} entry={entry} {...actions} />
        ))}
      </div>
      {compact && entries.length > 3 && (
        <button
          className="w-full min-h-12 border-t border-zinc-800 text-sm font-semibold text-accent hover:bg-zinc-800"
          onClick={showAll}
        >
          View all {entries.length} · {categories[category]}
        </button>
      )}
    </section>
  );
}
