"use client";
import { useState } from "react";
import { Timing } from "./Timing";
import Link from "@/components/shell/AdminNavigation";
import {
  ArrowUpRight,
  CalendarSync,
  ChevronDown,
  Users,
  HeartPulse,
  ShieldCheck,
  Umbrella,
  Wrench,
  AlarmClock,
  Heart,
  Waypoints,
  Car,
  CreditCard,
  HandCoins,
  CheckSquare,
  Map,
  Wallet,
  Bot,
  Target,
  Dumbbell,
  ShoppingBag,
  Library,
  BookOpen,
} from "lucide-react";
import {
  sourceCatalog,
  sourceRoute,
  isSourceId,
  type SourceId,
} from "@/lib/notifications/catalog";
import type {
  NotificationOverview,
  NotificationSourceActivationSummary,
  SourceRoute,
} from "@/lib/notifications/contracts";
import {
  primary,
  heading,
  muted,
  card,
  linkBtn,
  Toggle,
  type Mutate,
} from "./controls";
import { cn } from "@/lib/utils";

const icons = {
  recurring_expense: CalendarSync,
  person: Users,
  health_profile: HeartPulse,
  insurance_policy: Umbrella,
  warranty_item: ShieldCheck,
  maintenance_task: Wrench,
  reminder: AlarmClock,
  wishlist_item: Heart,
  vehicle: Car,
  emi_loan: CreditCard,
  lending_loan: HandCoins,
  todo: CheckSquare,
  compass_task: Map,
  expense: Wallet,
  ai_usage: Bot,
  habit: Target,
  fitness_workout: Dumbbell,
  shopping_list: ShoppingBag,
  book: Library,
  reading_item: BookOpen,
};

function RouteRow({
  id,
  source,
  data,
  mutate,
}: {
  id: SourceId;
  source: NotificationSourceActivationSummary;
  data: NotificationOverview;
  mutate: Mutate;
}) {
  const meta = sourceCatalog[id],
    Icon = icons[id];
  const [open, setOpen] = useState(false);
  const route = sourceRoute(data.settings, id);
  const [draft, setDraft] = useState(route);
  const [bad, invalid] = useState(false);
  const ids = draft.channel_ids;
  function setIds(channel_ids?: string[]) {
    setDraft({ ...draft, channel_ids });
  }
  const inbox = data.settings.inbox && route.inbox !== false;
  const active = data.channels.filter(
    (c) =>
      c.enabled && (!route.channel_ids || route.channel_ids.includes(c.id)),
  );
  const unavailable = source.module_enabled === false;
  const summary = unavailable
    ? "Module disabled"
    : !route.enabled
      ? "Paused"
      : !active.length
        ? inbox
          ? "Inbox only"
          : "No active channel"
        : route.channel_ids
          ? active.map((c) => c.name).join(", ")
          : "All active channels";
  async function save(next: SourceRoute) {
    if (
      await mutate(
        "settings",
        "PUT",
        { routes: { [id]: next } },
        `${meta.label} routing saved.`,
      )
    )
      setOpen(false);
  }
  return (
    <div className="border-t border-zinc-800 px-4 sm:px-5">
      <div className="flex items-center gap-2 py-2">
        <button
          aria-expanded={open}
          onClick={() => {
            setDraft(route);
            invalid(false);
            setOpen(!open);
          }}
          className="group flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 py-2 text-left"
        >
          <span className="rounded-xl bg-zinc-800/70 p-2.5 text-zinc-300 group-hover:text-accent">
            <Icon size={18} />
          </span>
          <span className="min-w-0 flex-1 basis-32">
            <span className="block text-sm font-semibold text-zinc-100">
              {meta.label}
            </span>
            <span className="text-xs text-zinc-400">
              {source.unavailable
                ? "Count unavailable"
                : `${source.eligible_count} configured · ${source.inherited_count} inherited`}
            </span>
          </span>
          <span
            className={cn(
              "flex min-w-0 items-center gap-1 pl-[50px] text-xs font-medium sm:max-w-[45%] sm:pl-0",
              route.enabled && !unavailable && !active.length && !inbox
                ? "text-warning"
                : "text-zinc-300",
            )}
          >
            <span className="truncate">{summary}</span>
            <ChevronDown
              size={14}
              className={cn("shrink-0", open && "rotate-180")}
            />
          </span>
        </button>
        <Toggle
          label={`Allow ${meta.label} reminders`}
          disabled={unavailable}
          on={!unavailable && route.enabled}
          change={() => save({ ...route, enabled: !route.enabled })}
        />
      </div>
      {open && (
        <div className="mb-4 rounded-xl bg-zinc-950/70 p-4 text-sm text-zinc-300">
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <h4 className="font-medium">{meta.detail}</h4>
            <Link
              className={linkBtn}
              href={
                unavailable
                  ? "/admin/settings?tab=modules"
                  : "/admin/" + meta.slug
              }
            >
              {unavailable ? "Module settings" : "Manage items"}
              <ArrowUpRight size={15} />
            </Link>
          </div>
          <p className="text-xs leading-relaxed text-zinc-400">
            {source.explicit_count} explicit · {source.inherited_count}{" "}
            inherited. Item preferences can further limit delivery.
          </p>
          {data.settings.inbox && (
            <label className="mt-2 flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                className="size-4 accent-accent"
                checked={draft.inbox !== false}
                onChange={(e) =>
                  setDraft({ ...draft, inbox: e.target.checked })
                }
              />
              Include in private inbox
            </label>
          )}
          <label className="mt-2 flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              className="size-4 accent-accent"
              checked={!ids}
              onChange={(e) => setIds(e.target.checked ? undefined : [])}
            />
            All active channels, including future ones
          </label>
          {ids && (
            <>
              {data.channels.map((c) => (
                <label
                  key={c.id}
                  className="flex min-h-11 items-center gap-2 [overflow-wrap:anywhere]"
                >
                  <input
                    type="checkbox"
                    className="size-4 shrink-0 accent-accent"
                    checked={ids.includes(c.id)}
                    onChange={(e) =>
                      setIds(
                        e.target.checked
                          ? [...ids, c.id]
                          : ids.filter((key) => key !== c.id),
                      )
                    }
                  />
                  {c.name}
                  {!c.enabled && " (paused)"}
                </label>
              ))}
              {ids.some((id) => !data.channels.some((c) => c.id === id)) && (
                <button
                  className={linkBtn}
                  onClick={() =>
                    setIds(
                      ids.filter((id) =>
                        data.channels.some((c) => c.id === id),
                      ),
                    )
                  }
                >
                  Clear removed channels
                </button>
              )}
              {!ids.length && (
                <p className="text-xs text-warning">
                  No external channels selected.
                </p>
              )}
            </>
          )}
          <Timing
            id={id}
            route={draft}
            change={setDraft}
            data={data}
            invalid={invalid}
          />
          {bad && (
            <p role="alert" className="mt-2 text-xs text-danger">
              Enter up to 10 unique days from 0 to 365, separated by commas.
            </p>
          )}
          {!route.enabled && (
            <p className="mt-2 text-xs text-warning">
              This module is paused. Enable it above after saving.
            </p>
          )}
          <div className="mt-3 flex gap-4">
            <button
              className={primary}
              disabled={bad}
              onClick={() => save({ ...draft, enabled: route.enabled })}
            >
              Save routing
            </button>
            <button className={linkBtn} onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
export function Routes({
  data,
  mutate,
}: {
  data: NotificationOverview;
  mutate: Mutate;
}) {
  const [query, setQuery] = useState("");
  const matches = data.sources.filter(
    (s) =>
      isSourceId(s.module_type) &&
      [s.label, sourceCatalog[s.module_type].detail]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <section className={card}>
      <div className="p-5">
        <h3 className={cn(heading, "flex items-center gap-2")}>
          <Waypoints size={18} />
          Module routing
        </h3>
        <p className={cn(muted, "mt-1")}>
          Choose the events, timing and destinations for each module. Only
          enable sensitive details on trusted channels.
        </p>
        <input
          type="search"
          placeholder="Find a module or event"
          aria-label="Find a module or event"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="mt-3 min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm"
        />
        {!matches.length && query && (
          <p className={muted}>No matching modules.</p>
        )}
      </div>
      {matches.map(
        (source) =>
          isSourceId(source.module_type) && (
            <RouteRow
              key={source.module_type}
              id={source.module_type}
              data={data}
              source={source}
              mutate={mutate}
            />
          ),
      )}
    </section>
  );
}
