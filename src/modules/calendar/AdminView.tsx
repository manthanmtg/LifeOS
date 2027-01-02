"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  List,
  Plus,
  RefreshCw,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { dueDay } from "@/lib/dashboard/reminders";
import { AdminModuleSkeleton } from "@/components/ui/Skeletons";
import Toast from "@/components/ui/Toast";
import { getDisabledModules } from "@/lib/admin-modules";
import { shift } from "@/lib/dashboard/period";
import { fetchSystem } from "@/lib/fetch-system";
import { cn } from "@/lib/utils";
import { localDay } from "@/modules/reminders/schedule";
import EventEditor, { primary } from "./EventEditor";
import { DayPanel, ScheduleList, sources } from "./ScheduleList";
import {
  byDate,
  eventEntry,
  formatDay,
  groupDays,
  monthDays,
  monthStart,
  reminderEntry,
  taskEntry,
  type EventRecord,
  type Source,
} from "./schedule";

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const views = { Month: CalendarDays, Agenda: List };
const control =
  "grid size-11 place-items-center rounded-xl text-zinc-300 hover:bg-zinc-800 transition-colors disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent";

async function read<T>(type: string, signal: AbortSignal): Promise<T[]> {
  const response = await fetch(
    "/api/content?module_type=" + type + "&view=calendar",
    { signal, cache: "no-store" },
  );
  if (!response.ok) throw Error();
  const { data } = await response.json();
  if (!Array.isArray(data)) throw Error();
  return data;
}

async function loadSources(reuse: boolean) {
  const response = await fetchSystem({ reuse });
  if (!response.ok) throw Error();
  const disabled = getDisabledModules((await response.json()).data);
  const available: Source[] = ["Events"];
  if (!disabled.has("todo")) available.push("Tasks");
  if (!disabled.has("reminders")) available.push("Reminders");
  return available;
}

async function loadCalendar(signal: AbortSignal, available: Source[]) {
  const [events, tasks, reminders] = await Promise.all([
    read<EventRecord>("calendar_event", signal),
    available.includes("Tasks")
      ? read<Parameters<typeof taskEntry>[0]>("todo", signal)
      : [],
    available.includes("Reminders")
      ? read<Parameters<typeof reminderEntry>[0]>("reminder", signal)
      : [],
  ]);
  return {
    available,
    entries: [
      ...events.map(eventEntry),
      ...tasks.flatMap(taskEntry),
      ...reminders.map(reminderEntry),
    ],
  };
}

export default function AdminView() {
  const [today, setToday] = useState(() => localDay(new Date()));
  const params = useSearchParams();
  const [day, select] = useState(() => {
    const requested = dueDay(params.get("date") ?? undefined);
    return requested && requested >= "0001-01-01" ? requested : today;
  });
  const selectedDay = useRef<HTMLButtonElement>(null);
  const [data, setData] = useState<Awaited<ReturnType<typeof loadCalendar>>>();
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const request = useRef<AbortController | null>(null);
  const enabledSources = useRef<Source[] | null>(null);
  const [view, setView] = useState<keyof typeof views>("Month");
  const [hidden, hide] = useState<Source[]>([]);
  const [draft, setDraft] = useState<{ record?: EventRecord }>();
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async (mode: "open" | "poll" | "manual") => {
    if (mode === "poll" && (document.hidden || request.current)) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    setRefreshing(mode === "manual");
    setToday(localDay(new Date()));
    try {
      // Avoid fetching the whole system configuration on each five-second tick.
      const available =
        mode === "poll" && enabledSources.current
          ? enabledSources.current
          : await loadSources(mode === "open");
      if (signal.aborted) return;
      enabledSources.current = available;
      const result = await loadCalendar(signal, available);
      if (signal.aborted) return;
      setData(result);
      setFailed(false);
      if (mode === "manual") setNotice("Calendar refreshed");
    } catch {
      if (!signal.aborted) setFailed(true);
    } finally {
      if (request.current === controller) {
        request.current = null;
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    void refresh("open");
    const timer = setInterval(() => void refresh("poll"), 5000);
    const onVisible = () => {
      if (!document.hidden) void refresh("open");
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      request.current?.abort();
      request.current = null;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  const month = monthStart(day);
  const days = useMemo(() => monthDays(month), [month]);
  const visible = useMemo(
    () =>
      data?.entries
        .filter((item) => !hidden.includes(item.source))
        .sort(byDate) ?? [],
    [data, hidden],
  );
  const groups = useMemo(() => groupDays(days, visible), [days, visible]);

  if (failed && !data)
    return (
      <div
        role="alert"
        className="flex flex-col items-center gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 px-6 py-16 text-center"
      >
        <AlertTriangle size={22} className="text-warning" aria-hidden="true" />
        <p className="text-sm text-zinc-200">Couldn’t load your calendar.</p>
        <button
          className={primary}
          disabled={refreshing}
          onClick={() => void refresh("manual")}
        >
          {refreshing ? "Retrying…" : "Try again"}
        </button>
      </div>
    );
  if (!data) return <AdminModuleSkeleton />;

  const inMonth = (date: string) => date.slice(0, 7) === month.slice(0, 7);
  const agenda = days.filter(
    (date) => inMonth(date) && groups.get(date)?.length,
  );
  const edit = (record?: EventRecord) => setDraft({ record });
  function move(offset: number) {
    const target = monthStart(day, offset);
    select(target === monthStart(today) ? today : target);
  }

  return (
    <div className="@container space-y-5 pb-3 tabular-nums">
      <div className="flex flex-wrap items-center justify-between gap-x-1 gap-y-1 @sm:gap-x-3">
        <h1
          className="text-xl @[23rem]:text-2xl font-semibold @2xl:text-3xl"
          aria-live="polite"
        >
          <span className="sr-only">Calendar, </span>
          {formatDay(day, { month: "long" })}{" "}
          <span className="font-normal text-zinc-400">{day.slice(0, 4)}</span>
        </h1>
        <div className="order-3 flex items-center @4xl:order-none">
          <button
            disabled={month === "0001-01-01"}
            aria-label="Previous month"
            className={control}
            onClick={() => move(-1)}
          >
            <ChevronLeft size={19} />
          </button>
          <button
            className="min-h-11 rounded-xl px-1 @[20rem]:px-2.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800"
            onClick={() => select(today)}
          >
            Today
          </button>
          <button
            disabled={month === "9999-12-01"}
            aria-label="Next month"
            className={control}
            onClick={() => move(1)}
          >
            <ChevronRight size={19} />
          </button>
        </div>
        <div
          className="order-4 flex rounded-xl border border-zinc-800 bg-zinc-900/60 p-1 @4xl:order-none @4xl:ml-auto"
          role="group"
          aria-label="Calendar view"
        >
          {(Object.keys(views) as (keyof typeof views)[]).map((name) => {
            const Icon = views[name];
            return (
              <button
                key={name}
                aria-pressed={view === name}
                onClick={() => setView(name)}
                className={cn(
                  "flex min-h-9 items-center justify-center gap-2 rounded-lg px-1.5 @[20rem]:px-2.5 text-sm font-medium transition-colors @sm:px-3",
                  view === name
                    ? "bg-zinc-800 text-zinc-50 shadow-sm"
                    : "text-zinc-400 hover:text-zinc-100",
                )}
              >
                <Icon size={15} className="hidden @sm:block" />
                {name}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            aria-label="New event"
            className={cn(primary, "px-3 @sm:px-4")}
            onClick={() => edit()}
          >
            <Plus size={17} />
            <span className="hidden @[20rem]:inline">New event</span>
          </button>
          <button
            aria-label="Refresh calendar"
            title="Refresh calendar"
            aria-busy={refreshing}
            disabled={refreshing}
            onClick={() => void refresh("manual")}
            className={cn(
              control,
              "border border-zinc-800 bg-zinc-900/60 disabled:text-accent",
            )}
          >
            <RefreshCw
              size={17}
              aria-hidden="true"
              className={cn(refreshing && "motion-safe:animate-spin")}
            />
          </button>
        </div>
        <div className="order-2 h-0 basis-full @4xl:hidden" />
      </div>

      {failed && (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-warning/25 bg-warning/10 px-3.5 py-2.5 text-sm text-zinc-200"
        >
          <AlertTriangle
            size={16}
            className="shrink-0 text-warning"
            aria-hidden="true"
          />
          <span>
            Couldn’t refresh the calendar. Showing the last schedule and
            retrying automatically.
          </span>
        </p>
      )}

      <div className="grid items-start gap-5 @4xl:grid-cols-[minmax(0,1fr)_17rem] @6xl:grid-cols-[minmax(0,1fr)_19rem]">
        <section
          aria-label={view}
          className="@container flex min-w-0 flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/40"
        >
          {view === "Month" ? (
            <>
              <div className="grid grid-cols-7 bg-zinc-900/60">
                {weekdays.map((name) => (
                  <div
                    key={name}
                    className="py-3 text-center text-xs font-semibold tracking-wider text-zinc-400 uppercase"
                  >
                    {name}
                  </div>
                ))}
              </div>
              <div className="grid auto-rows-fr grid-cols-7">
                {days.map((date, i) => {
                  const items = groups.get(date)!;
                  const selected = date === day;
                  const current = date === today;
                  const title = formatDay(date, {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  });
                  return (
                    <button
                      key={date}
                      ref={selected ? selectedDay : undefined}
                      tabIndex={selected ? 0 : -1}
                      onKeyDown={(e) => {
                        const offset = {
                          ArrowUp: -7,
                          ArrowDown: 7,
                          ArrowLeft: -1,
                          ArrowRight: 1,
                        }[e.key];
                        if (!offset) return;
                        e.preventDefault();
                        const target = shift(date, offset);
                        if (target < "0001-01-01" || !/^\d{4}-/.test(target))
                          return;
                        select(target);
                        requestAnimationFrame(() =>
                          selectedDay.current?.focus(),
                        );
                      }}
                      onClick={() => select(date)}
                      aria-pressed={selected}
                      aria-current={current ? "date" : undefined}
                      aria-label={
                        title +
                        ", " +
                        items.length +
                        (items.length === 1 ? " item" : " items")
                      }
                      title={[title, ...items.map((item) => item.title)].join(
                        "\n",
                      )}
                      className={cn(
                        "group relative flex min-h-[3.25rem] min-w-0 flex-col items-center gap-1 border-t border-zinc-800 p-1 text-sm transition-colors hover:bg-zinc-800/50 focus-visible:z-10 focus-visible:-outline-offset-2 @xl:min-h-[clamp(6.75rem,12.5dvh,9rem)] @xl:items-start @xl:pt-1.5",
                        i % 7 !== 6 && "@xl:border-r",
                        i % 7 > 4 && "bg-zinc-900/50",
                        !inMonth(date) && "bg-zinc-950/50 text-zinc-500",
                        selected &&
                          "bg-accent/10 ring-1 ring-inset ring-accent/70",
                      )}
                    >
                      <span
                        className={cn(
                          "grid size-7 shrink-0 place-items-center rounded-full font-medium",
                          current && "bg-accent font-bold text-zinc-950",
                          selected && !current && "bg-zinc-50 text-zinc-950",
                        )}
                      >
                        {Number(date.slice(-2))}
                      </span>
                      <span className="flex justify-center gap-1 @xl:hidden">
                        {items.slice(0, 3).map((item) => (
                          <span
                            key={item.id}
                            className={cn(
                              "size-1.5 rounded-full",
                              sources[item.source].dot,
                            )}
                          />
                        ))}
                      </span>
                      <span className="hidden w-full space-y-1 @xl:block">
                        {items.slice(0, 2).map((item) => (
                          <span
                            key={item.id}
                            className={cn(
                              "flex items-center gap-1 rounded-sm pr-1 text-left text-xs font-medium text-zinc-100",
                              sources[item.source].tint,
                            )}
                          >
                            <span
                              className={cn(
                                "h-5 w-0.5 shrink-0 rounded-full",
                                sources[item.source].dot,
                              )}
                            />
                            <span className="truncate">{item.title}</span>
                          </span>
                        ))}
                        {items.length > 2 && (
                          <span className="block px-1 text-left text-xs text-zinc-400">
                            +{items.length - 2} more
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          ) : agenda.length ? (
            <div className="divide-y divide-zinc-800 px-3 @sm:px-5">
              {agenda.map((date) => (
                <div
                  key={date}
                  className="grid grid-cols-[3rem_minmax(0,1fr)] gap-2 py-2 @sm:grid-cols-[5rem_minmax(0,1fr)]"
                >
                  <button
                    aria-label={formatDay(date, {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })}
                    aria-pressed={date === day}
                    onClick={() => select(date)}
                    className={cn(
                      "self-start rounded-xl py-2 text-xs font-semibold uppercase text-zinc-400 hover:bg-zinc-800",
                      date === day && "bg-accent/15 text-zinc-100",
                    )}
                  >
                    {formatDay(date, { weekday: "short" })}
                    <span className="mt-1 block text-xl">
                      {Number(date.slice(-2))}
                    </span>
                  </button>
                  <ScheduleList
                    items={groups.get(date)!}
                    day={date}
                    edit={edit}
                  />
                </div>
              ))}
            </div>
          ) : (
            <p className="py-20 text-center text-sm text-zinc-400">
              No plans to show this month.
            </p>
          )}

          <div
            className={cn(
              "flex flex-wrap items-center gap-x-2 border-zinc-800 px-2 py-1 @sm:gap-x-4 @sm:px-4",
              view === "Agenda" ? "order-first border-b" : "border-t",
            )}
            role="group"
            aria-label="Show on calendar"
          >
            {data.available.map((name) => {
              const active = !hidden.includes(name);
              return (
                <button
                  key={name}
                  aria-pressed={active}
                  onClick={() =>
                    hide(
                      active
                        ? [...hidden, name]
                        : hidden.filter((s) => s !== name),
                    )
                  }
                  className={cn(
                    "flex min-h-11 items-center gap-1.5 rounded-lg px-1.5 text-xs font-medium hover:bg-zinc-800 @sm:gap-2 @sm:px-2 @sm:text-sm",
                    active ? "text-zinc-200" : "text-zinc-400 line-through",
                  )}
                >
                  <span
                    className={cn(
                      "size-2 rounded-full",
                      active ? sources[name].dot : "bg-zinc-600",
                    )}
                  />
                  {name}
                </button>
              );
            })}
          </div>
        </section>
        <DayPanel
          day={day}
          today={today}
          items={groups.get(day) ?? []}
          next={visible.filter((item) => item.date > day).slice(0, 3)}
          select={select}
          edit={edit}
        />
      </div>

      {draft && (
        <EventEditor
          day={day}
          record={draft.record}
          close={() => setDraft(undefined)}
          onChange={(id, payload) => {
            // A read started before the write could undo the saved change.
            request.current?.abort();
            request.current = null;
            setRefreshing(false);
            setData((current) => {
              if (!current) return current;
              const entries = current.entries.filter((item) => item.id !== id);
              if (payload) entries.push(eventEntry({ _id: id, payload }));
              return { ...current, entries };
            });
            if (payload) {
              hide(hidden.filter((name) => name !== "Events"));
              select(payload.date);
            }
            setNotice(
              !payload
                ? "Event deleted"
                : draft.record
                  ? "Changes saved"
                  : "Event created",
            );
            setDraft(undefined);
          }}
        />
      )}
      <Toast
        message={notice}
        type="success"
        isVisible={!!notice}
        onClose={() => setNotice("")}
      />
    </div>
  );
}
