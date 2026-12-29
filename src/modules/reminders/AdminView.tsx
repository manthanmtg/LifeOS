"use client";

import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import {
  Bell,
  CalendarDays,
  CircleCheck,
  Flag,
  List,
  Plus,
  Search,
  Sparkle,
  Sun,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Reminder } from "@/lib/schemas";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import Toast from "@/components/ui/Toast";
import { AdminModuleSkeleton } from "@/components/ui/Skeletons";
import Calendar from "./Calendar";
import Editor, { primary } from "./Editor";
import NextUp from "./NextUp";
import ReminderRow from "./ReminderRow";
import {
  dayLabel,
  localDay,
  inMinutes,
  tomorrowMorning,
  type Item,
} from "./schedule";

const tabs = { All: List, Today: Sun, Flagged: Flag, Completed: CircleCheck };
type Tab = keyof typeof tabs;
type Draft = { item?: Item; date: Date };
const iconButton =
  "grid size-11 place-items-center rounded-xl hover:bg-zinc-800 text-zinc-400 hover:text-zinc-100";

export default function AdminView() {
  const linkedId = useSearchParams().get("reminder");
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const [now, setNow] = useState(() => new Date());
  const [tab, setTab] = useState<Tab>("All");
  const [day, setDay] = useState("");
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState<Draft>();
  const [deleting, setDeleting] = useState<Item>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/content?module_type=reminder", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw Error();
        const { data } = await response.json();
        if (!Array.isArray(data)) throw Error();
        if (!controller.signal.aborted) {
          setItems(data);
          setFailed(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15000);
    function refresh() {
      setNow(new Date());
      setLoading(true);
      retry((n) => n + 1);
    }
    window.addEventListener("lifeos-reminders-changed", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("lifeos-reminders-changed", refresh);
    };
  }, []);

  if (loading) return <AdminModuleSkeleton />;
  if (failed)
    return (
      <div role="alert" className="py-16 text-center">
        Couldn’t load reminders.{" "}
        <button
          className="underline"
          onClick={() => {
            setLoading(true);
            retry((n) => n + 1);
          }}
        >
          Try again
        </button>
      </div>
    );

  const today = localDay(now);
  const active = items
    .filter((i) => !i.payload.completed_at)
    .sort((a, b) => a.payload.due_at.localeCompare(b.payload.due_at));
  const next = active.find((i) => new Date(i.payload.due_at) > now);
  const counts = new Map<string, number>();
  for (const { payload } of active) {
    const key = localDay(new Date(payload.due_at));
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const query = search.trim().toLowerCase();
  const filtered = linkedId
    ? items.filter((item) => item._id === linkedId)
    : tab === "Completed"
      ? items
          .filter((i) => i.payload.completed_at)
          .sort((a, b) =>
            b.payload.completed_at!.localeCompare(a.payload.completed_at!),
          )
      : active;
  const groups = new Map<string, Item[]>();
  for (const item of filtered) {
    const p = item.payload;
    const due = new Date(p.due_at);
    const key = localDay(due);
    if (
      !linkedId &&
      ((day && day !== key) ||
        (tab === "Today" && key !== today) ||
        (tab === "Flagged" && !p.flagged) ||
        (query && !(p.title + " " + p.notes).toLowerCase().includes(query)))
    )
      continue;
    const group = p.completed_at
      ? "Completed"
      : due <= now
        ? "Overdue"
        : dayLabel(key, today);
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group)!.push(item);
  }
  function changeTab(value: Tab) {
    if (linkedId) {
      const url = new URL(window.location.href);
      url.searchParams.delete("reminder");
      window.history.replaceState(null, "", url);
      setSearch("");
      setSearchOpen(false);
    }
    setTab(value);
    setDay("");
    setCalendarOpen(false);
  }
  function create(date = inMinutes(new Date(), 60)) {
    setError("");
    if (day && localDay(date) !== day) {
      date = new Date(day + (day === today ? "T23:59" : "T09:00"));
    }
    setDraft({ date });
  }
  function edit(item: Item) {
    setError("");
    setDraft({ item, date: new Date(item.payload.due_at) });
  }
  async function save(
    item: Item | undefined,
    payload: Reminder | undefined,
    message: string,
  ) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(
        item ? "/api/content/" + item._id : "/api/content",
        {
          method: !payload ? "DELETE" : item ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: payload
            ? JSON.stringify({
                module_type: "reminder",
                is_public: false,
                payload,
              })
            : undefined,
        },
      );
      const result = await response.json();
      if (!response.ok || !result.success) throw Error();
      setItems((rows) =>
        !item
          ? [result.data, ...rows]
          : !payload
            ? rows.filter((r) => r._id !== item._id)
            : rows.map((r) => (r._id === item._id ? { ...r, payload } : r)),
      );
      if ((draft && !item) || (linkedId && !payload)) {
        changeTab("All");
        setSearch("");
        setSearchOpen(false);
      }
      setDraft(undefined);
      setDeleting(undefined);
      setNotice(message);
      setNow(new Date());
    } catch {
      setDeleting(undefined);
      setError("Couldn’t save this change. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="pb-8 pt-3 lg:pt-1">
      <header className="flex justify-between gap-2 items-center mb-7">
        <div>
          <h1 className="font-semibold tracking-tight text-2xl sm:text-3xl">
            Reminders
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            {now.toLocaleDateString(undefined, {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
          </p>
        </div>
        <button
          className={cn(primary, "px-3 sm:px-4")}
          onClick={() => create()}
        >
          <Plus size={18} />
          <span>
            New<span className="hidden sm:inline"> reminder</span>
          </span>
        </button>
      </header>
      <div className="grid gap-6 xl:gap-9 md:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[minmax(0,1fr)_21rem]">
        <section className="min-w-0">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-x-1 border-b border-zinc-800">
            <div
              className="flex gap-2.5 sm:gap-5"
              role="group"
              aria-label="Filter reminders"
            >
              {(Object.keys(tabs) as Tab[]).map((key) => {
                const Icon = tabs[key];
                const selected = !linkedId && tab === key && !day;
                return (
                  <button
                    key={key}
                    onClick={() => changeTab(key)}
                    aria-pressed={selected}
                    className={cn(
                      "inline-flex min-h-12 items-center gap-1.5 whitespace-nowrap border-b-2 text-xs font-medium transition-colors sm:text-sm",
                      selected
                        ? "text-accent border-accent"
                        : "border-transparent text-zinc-400 hover:text-zinc-100",
                    )}
                  >
                    <Icon size={16} className="hidden xl:block" />
                    {key}
                  </button>
                );
              })}
            </div>
            <div className="ml-auto flex shrink-0">
              <button
                type="button"
                aria-label="Search reminders"
                aria-expanded={searchOpen}
                aria-controls={
                  searchOpen ? "reminders-search-panel" : undefined
                }
                className={iconButton}
                onClick={() => {
                  if (linkedId) changeTab("All");
                  setSearchOpen(!searchOpen);
                  setSearch("");
                }}
              >
                <Search size={18} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={cn(iconButton, "md:hidden")}
                aria-label="Show calendar"
                aria-expanded={calendarOpen}
                aria-controls={
                  calendarOpen ? "reminders-mobile-calendar" : undefined
                }
                onClick={() => setCalendarOpen(!calendarOpen)}
              >
                <CalendarDays size={18} aria-hidden="true" />
              </button>
            </div>
          </div>
          {linkedId && (
            <button
              onClick={() => changeTab("All")}
              className="mb-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-accent/10 px-4 text-sm text-accent"
            >
              Show all reminders
              <X size={15} />
            </button>
          )}
          {!linkedId && searchOpen && (
            <div
              id="reminders-search-panel"
              className="flex items-center border border-zinc-700 rounded-xl pl-3 mb-5 focus-within:border-accent"
            >
              <input
                autoFocus
                aria-label="Search titles and notes"
                className="flex-1 min-w-0 outline-none text-base sm:text-sm"
                placeholder="Search titles and notes"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <button
                className={iconButton}
                aria-label="Close search"
                onClick={() => {
                  setSearchOpen(false);
                  setSearch("");
                }}
              >
                <X size={16} />
              </button>
            </div>
          )}
          {calendarOpen && (
            <div id="reminders-mobile-calendar" className="md:hidden mb-4">
              <Calendar
                today={today}
                selected={day}
                counts={counts}
                select={(key) => {
                  changeTab("All");
                  setDay(key);
                }}
              />
            </div>
          )}
          {day && !linkedId && (
            <button
              onClick={() => changeTab("All")}
              className="mb-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-accent/10 px-4 text-sm text-accent"
            >
              {dayLabel(day, today)}
              <X size={15} />
            </button>
          )}
          <fieldset
            disabled={busy}
            className="space-y-6 min-w-0 disabled:opacity-60"
          >
            {Array.from(groups, ([label, rows]) => {
              const headingId = `reminders-group-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
              return (
                <section key={label} aria-labelledby={headingId}>
                  <h2
                    id={headingId}
                    className={cn(
                      "font-semibold mb-2.5 flex items-center gap-2",
                      label === "Overdue" && "text-danger",
                    )}
                  >
                    {label}
                    <span className="text-xs rounded-full bg-zinc-800/70 text-zinc-300 px-2 py-0.5">
                      {rows.length}
                    </span>
                  </h2>
                  <ul className="divide-y divide-zinc-800 rounded-2xl border border-zinc-800 bg-zinc-900/40">
                    {rows.map((item) => (
                      <ReminderRow
                        key={item._id}
                        now={now}
                        item={item}
                        edit={() => edit(item)}
                        remove={() => setDeleting(item)}
                        update={(p, msg) => save(item, p, msg)}
                      />
                    ))}
                  </ul>
                </section>
              );
            })}
          </fieldset>
          {linkedId && !groups.size && (
            <p role="status" className="py-8 text-center text-zinc-400">
              This reminder is no longer available.
            </p>
          )}
          {!linkedId && !groups.size && (
            <div className="text-center py-16 sm:py-20">
              <div
                aria-hidden="true"
                className="relative mx-auto mb-7 grid size-20 place-items-center rounded-full text-accent bg-accent/10 ring-1 ring-accent/20 outline outline-offset-8 outline-accent/10"
              >
                <Bell
                  size={39}
                  strokeWidth={1.5}
                  className="-rotate-12 fill-accent/20"
                />
                <Sparkle
                  className="absolute -right-2 top-0 fill-warning text-warning"
                  size={16}
                />
                <Sparkle
                  className="absolute -left-4 bottom-3 fill-accent"
                  size={12}
                />
              </div>
              <h2 className="text-xl font-semibold tracking-tight">
                {query
                  ? "No matches"
                  : day
                    ? "Nothing planned"
                    : tab === "Completed"
                      ? "No completed reminders"
                      : tab === "Flagged"
                        ? "No flagged reminders"
                        : tab === "Today"
                          ? "Today is clear"
                          : items.length
                            ? "You’re all caught up"
                            : "Your schedule is clear"}
              </h2>
              <p className="mt-2 text-sm text-zinc-400">
                {query
                  ? "Try another title or note."
                  : tab === "Completed"
                    ? "Check off a one-time reminder to see it here."
                    : tab === "Flagged"
                      ? "Flag a reminder to keep it here."
                      : "Set a time for something you want to remember."}
              </p>
              {!query && (tab === "All" || tab === "Today") && (
                <div className="mt-6 flex flex-wrap gap-2 justify-center">
                  {day ? (
                    <button onClick={() => create()} className={primary}>
                      Add for {dayLabel(day, today)}
                    </button>
                  ) : (
                    <>
                      <button
                        className="inline-flex items-center gap-1.5 min-h-11 px-3 rounded-xl text-sm bg-zinc-900 border border-zinc-800 hover:border-accent"
                        onClick={() => create()}
                      >
                        <Plus size={15} />
                        In 1 hour
                      </button>
                      <button
                        className="inline-flex items-center gap-1.5 min-h-11 px-3 rounded-xl text-sm bg-zinc-900 border border-zinc-800 hover:border-accent"
                        onClick={() => create(tomorrowMorning(new Date()))}
                      >
                        <Sun size={15} className="text-warning" />
                        Tomorrow, 9 AM
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
        <aside className="hidden md:block space-y-5">
          <NextUp
            item={next}
            today={today}
            open={() => (next ? edit(next) : create())}
          />
          <Calendar
            today={today}
            selected={day}
            counts={counts}
            select={(key) => {
              changeTab("All");
              setDay(key);
            }}
          />
        </aside>
      </div>
      {draft && (
        <Editor
          initial={draft.item?.payload}
          date={draft.date}
          busy={busy}
          error={error}
          onClose={() => {
            if (!busy) {
              setDraft(undefined);
              setError("");
            }
          }}
          onSave={(p) =>
            save(
              draft.item,
              p,
              draft.item ? "Reminder updated" : "Reminder added",
            )
          }
        />
      )}
      {deleting && (
        <ConfirmDialog
          isOpen
          title="Delete reminder?"
          description={
            "“" + deleting.payload.title + "” will be permanently deleted."
          }
          confirmLabel="Delete"
          onConfirm={() => save(deleting, undefined, "Reminder deleted")}
          onClose={() => {
            if (!busy) setDeleting(undefined);
          }}
        />
      )}
      <Toast
        message={error || notice}
        type={error ? "error" : "success"}
        isVisible={!draft && !!(notice || error)}
        onClose={() => {
          setNotice("");
          setError("");
        }}
      />
    </div>
  );
}
