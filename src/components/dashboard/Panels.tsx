"use client";
import Link from "@/components/shell/AdminNavigation";
import { useId, useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  CalendarClock,
  Circle,
  Clock3,
  Lightbulb,
  ListChecks,
  Presentation,
  ReceiptText,
  Notebook,
  HeartPulse,
  Users,
  ChevronRight,
  CheckCheck,
} from "lucide-react";
import type { Briefing, Signal } from "@/lib/dashboard/briefing";
import type { Spending } from "@/lib/dashboard/spending";
import { distance, shift, type Range } from "@/lib/dashboard/period";
import { cn } from "@/lib/utils";
import { label } from "./views";

const quiet = "text-xs text-zinc-400 leading-relaxed";
const action =
  "inline-flex items-center justify-center min-h-[44px] min-w-[44px] lg:min-h-10 lg:min-w-10 rounded-xl hover:bg-zinc-800 text-zinc-400 hover:text-zinc-100";
const link =
  "flex items-center gap-3 min-w-0 flex-1 py-3 rounded-xl hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70";
const date = (
  key: string,
  options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" },
) => new Date(key + "T12:00:00").toLocaleDateString(undefined, options);
export function interval(r: Range) {
  return date(r.from) + (r.from === r.to ? "" : " – " + date(r.to));
}
export function Panel({
  title,
  children,
  extra,
}: {
  title: string;
  children: ReactNode;
  extra?: ReactNode;
}) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className="surface h-full p-5 sm:p-6 min-w-0"
    >
      <div className="flex justify-between items-center gap-2 flex-wrap mb-2 min-h-8">
        <h2 id={headingId} className="text-lg font-semibold tracking-tight">
          {title}
        </h2>
        {extra}
      </div>
      {children}
    </section>
  );
}
function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-3 items-center text-sm text-zinc-400 py-6">
      <CheckCheck size={19} />
      {children}
    </div>
  );
}
function Glyph({
  module,
  urgent = false,
}: {
  module: string;
  urgent?: boolean;
}) {
  const Icon =
    (
      {
        todo: ListChecks,
        ideas: Lightbulb,
        slides: Presentation,
        bills: ReceiptText,
        blog: Notebook,
        health: HeartPulse,
        people: Users,
      } as Record<string, typeof ListChecks>
    )[module] || CalendarClock;
  return (
    <span
      className={cn(
        "size-10 shrink-0 rounded-xl grid place-items-center bg-accent/10 text-accent",
        module === "ideas" && "bg-warning/10 text-warning",
        urgent && "bg-danger/10 text-danger",
      )}
    >
      <Icon size={19} />
    </span>
  );
}
export function useQueueVisibility(
  data: Briefing | undefined,
  upcoming: boolean,
) {
  const storageKey = upcoming
    ? "dashboard.snoozed.agenda"
    : "dashboard.snoozed.attention";
  const [hidden, hide] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) || "{}") || {};
    } catch {
      return {};
    }
  });
  const today = data?.today ?? "";
  const all = (upcoming ? data?.agenda : data?.queue) ?? [];
  const visible = all.filter((i) => !hidden[i.id] || hidden[i.id] < today);
  function change(value: Record<string, string>) {
    const current = Object.fromEntries(
      Object.entries(value).filter(([, until]) => until >= today),
    );
    hide(current);
    try {
      localStorage.setItem(storageKey, JSON.stringify(current));
    } catch {
      /* Session only */
    }
  }
  return {
    visible,
    hiddenCount: all.length - visible.length,
    snooze: (id: string, until: string) => change({ ...hidden, [id]: until }),
    restore: () => {
      const restored = { ...hidden };
      for (const item of all) delete restored[item.id];
      change(restored);
    },
  };
}

export function Queue({
  data,
  upcoming,
  visibility,
  complete,
  busy,
}: {
  data: Briefing;
  upcoming: boolean;
  visibility: ReturnType<typeof useQueueVisibility>;
  complete: (key: string) => void;
  busy: boolean;
}) {
  const { visible, hiddenCount, snooze, restore } = visibility;
  const [expanded, expand] = useState(false);
  const [options, pick] = useState<Signal | null>(null);
  const [filter, setFilter] = useState("all");
  const choices = new Map<string, number>();
  for (const item of visible) {
    const key =
      item.date && item.date < data.today
        ? "overdue"
        : item.date === data.today
          ? "today"
          : null;
    if (key) choices.set(key, (choices.get(key) ?? 0) + item.count);
    choices.set(item.module, (choices.get(item.module) ?? 0) + item.count);
  }
  const selected = choices.has(filter) && visible.length > 3 ? filter : "all";
  const matching =
    selected === "all"
      ? visible
      : visible.filter((item) =>
          selected === "overdue"
            ? item.date && item.date < data.today
            : selected === "today"
              ? item.date === data.today
              : item.module === selected,
        );
  const count = matching.reduce((n, s) => n + s.count, 0);
  const showingAll = expanded || selected !== "all";
  function reset() {
    expand(false);
    setFilter("all");
    pick(null);
  }
  return (
    <Panel
      title={upcoming ? "Coming up" : "Needs attention"}
      extra={
        visible.length > 3 ? (
          <button
            className="text-sm font-medium text-accent min-h-10"
            aria-expanded={showingAll}
            onClick={() => (showingAll ? reset() : expand(true))}
          >
            {showingAll ? "Show less" : "Show all (" + count + ")"}
          </button>
        ) : null
      }
    >
      {visible.length > 3 && choices.size > 1 && (
        <div className="mt-1 flex flex-wrap gap-2 items-center text-xs">
          {!upcoming &&
            ["overdue", "today"].map((key) =>
              choices.has(key) ? (
                <button
                  type="button"
                  key={key}
                  aria-pressed={selected === key}
                  className={cn(
                    "rounded-lg border min-h-9 px-2 font-medium",
                    selected === key
                      ? "border-accent bg-accent/10 text-zinc-100"
                      : "border-zinc-800 text-zinc-300 hover:bg-zinc-800",
                  )}
                  onClick={() => {
                    if (selected === key) reset();
                    else {
                      pick(null);
                      setFilter(key);
                    }
                  }}
                >
                  {key === "today" ? "Today" : "Overdue"} · {choices.get(key)}
                </button>
              ) : null,
            )}
          <select
            className="min-h-9 px-2 rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-200 min-w-0 max-w-full"
            aria-label={
              upcoming
                ? "Filter upcoming by module"
                : "Filter attention by module"
            }
            value={
              selected === "overdue" || selected === "today" ? "all" : selected
            }
            onChange={(e) => {
              pick(null);
              setFilter(e.target.value);
              expand(true);
            }}
          >
            <option value="all">All modules</option>
            {Array.from(choices)
              .filter(([key]) => key !== "today" && key !== "overdue")
              .sort(([a], [b]) => label(a).localeCompare(label(b)))
              .map(([key, n]) => (
                <option key={key} value={key}>
                  {label(key)} ({n})
                </option>
              ))}
          </select>
        </div>
      )}
      {!visible.length && (
        <Empty>
          {hiddenCount
            ? "All items are hidden."
            : upcoming
              ? "No scheduled items ahead."
              : "Nothing waiting for review."}
        </Empty>
      )}
      <div
        key={selected}
        className={cn(
          "divide-y divide-zinc-800 [&>div>div:first-child]:min-h-20",
          showingAll && "max-h-[32rem] overflow-y-auto pr-1",
        )}
      >
        {matching.slice(0, showingAll ? matching.length : 3).map((item) => {
          const delta = item.date ? distance(data.today, item.date) : null;
          const urgent = delta !== null && delta < 0;
          return (
            <div key={item.id}>
              <div className="flex items-center">
                <Link
                  prefetch={false}
                  href={
                    item.href ??
                    "/admin/" +
                      item.module +
                      (urgent && item.module === "recurring-expenses"
                        ? "?status=overdue"
                        : "")
                  }
                  className={link}
                >
                  {upcoming && item.date ? (
                    <span className="text-center w-10 shrink-0 text-lg font-semibold leading-tight">
                      <span className="block text-xs text-accent uppercase">
                        {date(item.date, { month: "short" })}
                      </span>
                      {item.date.slice(-2)}
                    </span>
                  ) : (
                    <Glyph module={item.module} urgent={urgent} />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold break-words line-clamp-2">
                      {item.title}
                    </span>
                    <span className={cn(quiet, "block")}>
                      {item.detail}
                      {!upcoming && item.date && " · " + date(item.date)}
                    </span>
                  </span>
                  {delta !== null && (
                    <span
                      className={cn(
                        "text-xs font-medium shrink-0",
                        urgent
                          ? "text-danger"
                          : delta === 0
                            ? "bg-warning/15 rounded-md px-2 py-1 text-zinc-100 font-semibold"
                            : "text-zinc-400",
                      )}
                    >
                      {urgent
                        ? "Overdue"
                        : delta === 0
                          ? "Today"
                          : delta === 1
                            ? "Tomorrow"
                            : "In " + delta + "d"}
                    </span>
                  )}
                </Link>
                {item.task && (
                  <button
                    className={action}
                    disabled={busy}
                    onClick={() => complete(item.task!)}
                    aria-label={"Complete " + item.title}
                  >
                    <Circle size={20} />
                  </button>
                )}
                <button
                  className={action}
                  title="Snooze or dismiss"
                  aria-label={"Snooze " + item.title}
                  aria-expanded={options === item}
                  onClick={() => pick(options === item ? null : item)}
                >
                  <Clock3 size={16} />
                </button>
              </div>
              {options === item && (
                <div className="flex flex-wrap justify-end gap-3 text-xs">
                  {["Until tomorrow", "For a week", "Dismiss"].map(
                    (text, n) => (
                      <button
                        className={action}
                        key={text}
                        onClick={() => {
                          snooze(
                            item.id,
                            [data.today, shift(data.today, 6), "9999-12-31"][n],
                          );
                          pick(null);
                        }}
                      >
                        {text}
                      </button>
                    ),
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {hiddenCount > 0 && (
        <button className="text-xs text-accent min-h-10" onClick={restore}>
          Restore {hiddenCount} hidden
        </button>
      )}
    </Panel>
  );
}
export function Recent({ data }: { data: Briefing }) {
  return (
    <Panel
      title="Continue"
      extra={<span className={quiet}>Recently updated</span>}
    >
      {!data.recent.length && <Empty>Your recent work will appear here.</Empty>}
      <div className="divide-y divide-zinc-800">
        {data.recent.slice(0, 3).map((r, i) => (
          <Link
            prefetch={false}
            className={link}
            key={i}
            href={"/admin/" + r.module + "?id=" + r.id}
          >
            <Glyph module={r.module} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold truncate">{r.title}</p>
              <p className={quiet}>
                {label(r.module)} ·{" "}
                {new Date(r.updated).toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                })}
              </p>
            </div>
            <ChevronRight size={16} className="text-zinc-500" />
          </Link>
        ))}
      </div>
    </Panel>
  );
}
export function Review({
  data,
  modules,
}: {
  data: Briefing;
  modules: string[];
}) {
  const { activity: a, bins, step, period } = data;
  const max = Math.max(1, ...bins);
  return (
    <Panel
      title="Activity review"
      extra={<span className={quiet}>{interval(period)}</span>}
    >
      <div className="flex flex-wrap gap-x-8 gap-y-3 py-2">
        {(
          [
            ["todo", a.tasks, "Tasks done"],
            ["ideas", a.ideas, "Ideas captured"],
            ["fitness", a.workouts, "Workouts"],
            ["fitness", a.minutes, "Active minutes"],
            ["habits", a.habits, "Habit check-ins"],
          ] as const
        ).map(
          ([key, n, title]) =>
            modules.includes(key) && (
              <Link
                prefetch={false}
                key={title}
                href={"/admin/" + key}
                className="hover:text-accent"
              >
                <p className="text-2xl font-semibold tabular-nums">{n}</p>
                <p className={quiet}>{title}</p>
              </Link>
            ),
        )}
      </div>
      <div
        className="flex gap-1 h-10 mt-2 items-end"
        role="img"
        aria-label={
          "Activity per " +
          step +
          " day interval, excluding minutes. " +
          bins.join(", ")
        }
      >
        {bins.map((v, i) => (
          <div
            key={i}
            title={date(shift(period.from, i * step)) + " · " + v}
            className={cn(
              "flex-1 rounded-sm",
              v ? "bg-accent/80" : "bg-zinc-800",
            )}
            style={{ height: Math.max(6, (v / max) * 100) + "%" }}
          />
        ))}
      </div>
      <p className={cn(quiet, "mt-2")}>
        {step === 1 ? "Daily activity" : "Activity every " + step + " days"} ·{" "}
        {bins.reduce((a, b) => a + b, 0)} recorded actions
      </p>
    </Panel>
  );
}
export function Spend({
  data,
  budget,
  preferred,
}: {
  data: Spending;
  budget: number;
  preferred: string;
}) {
  const [code, choose] = useState("");
  const entry =
    data.currencies.find((c) => c.currency === code) || data.currencies[0];
  const [details, show] = useState(false);
  const categoriesId = useId();
  const more = (
    <Link
      href="/admin/expenses"
      prefetch={false}
      aria-label="Open Expenses"
      className={cn(action, "-my-1")}
    >
      <ArrowUpRight size={17} />
    </Link>
  );
  if (!entry)
    return (
      <Panel title="Spending" extra={more}>
        <Empty>No spending recorded for {interval(data.period)}.</Empty>
      </Panel>
    );
  const { currency, total, series, previous, trend, baseline, categories } =
    entry;
  const max = Math.max(total, baseline, 1);
  const money = (n: number) =>
    new Intl.NumberFormat(currency === "INR" ? "en-IN" : undefined, {
      style: "currency",
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(n);
  const points = (values: number[]) =>
    [0, ...values]
      .map(
        (n, i) =>
          (400 * i) / Math.max(series.length, previous.length) +
          "," +
          (92 - (n / max) * 86),
      )
      .join(" ");
  const cycleEnd = new Date(data.period.from);
  cycleEnd.setUTCMonth(cycleEnd.getUTCMonth() + 1);
  const cycleDays = distance(
    data.period.from,
    cycleEnd.toISOString().slice(0, 10),
  );
  const forecast =
    data.isMonth &&
    data.period.days >= 7 &&
    data.period.days < cycleDays &&
    series.filter((n, i) => n > (series[i - 1] || 0)).length >= 5
      ? Math.round((total * cycleDays) / data.period.days)
      : null;
  const percent =
    currency === preferred && budget > 0 && data.isMonth
      ? Math.round((total / budget) * 100)
      : null;
  return (
    <Panel
      title="Spending"
      extra={
        <div className="flex items-center gap-1">
          {data.currencies.length > 1 && (
            <select
              aria-label="Spending currency"
              className="text-sm bg-transparent"
              value={currency}
              onChange={(e) => choose(e.target.value)}
            >
              {data.currencies.map((c) => (
                <option key={c.currency}>{c.currency}</option>
              ))}
            </select>
          )}
          {more}
        </div>
      }
    >
      <p className="text-3xl font-semibold tracking-tight break-words tabular-nums">
        {money(total)}
      </p>
      <p className={cn(quiet, "mt-1")}>
        {trend == null
          ? "No comparable baseline"
          : trend === 0
            ? "Unchanged"
            : Math.abs(trend) + "% " + (trend > 0 ? "higher" : "lower")}
        {categories.length > 0 && " · " + categories[0][0] + " leads"}
      </p>
      <svg
        className="w-full h-24 my-3"
        preserveAspectRatio="none"
        role="img"
        aria-label={
          "Cumulative spending " +
          money(total) +
          ", prior period " +
          money(baseline)
        }
        viewBox="0 0 400 96"
      >
        <defs>
          <linearGradient id="spending-fill" x2="0" y2="1">
            <stop stopColor="var(--accent)" stopOpacity=".25" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity=".02" />
          </linearGradient>
        </defs>
        <path d="M0 6H400M0 49H400M0 92H400" stroke="var(--zinc-800)" />
        <polygon
          points={points(series) + " 400,92"}
          fill="url(#spending-fill)"
        />
        {baseline > 0 && (
          <polyline
            points={points(previous)}
            stroke="var(--zinc-500)"
            strokeWidth={2}
            strokeDasharray="5 4"
            fill="none"
          />
        )}
        <polyline
          points={points(series)}
          stroke="var(--accent)"
          strokeWidth={3}
          strokeLinejoin="round"
          fill="none"
        />
      </svg>
      <div className={cn(quiet, "flex gap-x-5 gap-y-1 flex-wrap")}>
        <span>
          <span className="inline-block w-4 align-middle mr-1 border-t-2 border-accent" />
          {interval(data.period)}
        </span>
        {baseline > 0 && (
          <span>
            <span className="inline-block w-4 align-middle mr-1 border-t-2 border-dashed border-zinc-500" />
            {interval(data.period.previous)} · {money(baseline)}
          </span>
        )}
      </div>
      {percent !== null && (
        <div className="mt-3">
          <p className="text-xs mb-1">
            {percent}% of monthly budget · {money(Math.abs(budget - total))}{" "}
            {total > budget ? "over" : "left"}
          </p>
          <div
            role="progressbar"
            aria-label="Monthly budget used"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.max(0, Math.min(percent, 100))}
            aria-valuetext={`${percent}% of monthly budget used`}
            className="h-1.5 rounded bg-zinc-800"
          >
            <div
              className={cn(
                "h-full rounded",
                total > budget ? "bg-danger" : "bg-success",
              )}
              style={{ width: Math.min(percent, 100) + "%" }}
            />
          </div>
        </div>
      )}
      {categories.length > 0 && (
        <>
          <button
            className="text-xs font-medium mt-2 py-2 text-accent"
            onClick={() => show(!details)}
            aria-expanded={details}
            aria-controls={categoriesId}
          >
            {details ? "Hide" : "Show"} top categories
          </button>
          {details && (
            <div id={categoriesId}>
              {forecast !== null && (
                <p className={quiet}>
                  At this daily average, the month would end at{" "}
                  {money(forecast)}.
                </p>
              )}
              {categories.map(([cat, n]) => (
                <p
                  key={cat}
                  className="flex text-sm justify-between gap-2 py-1"
                >
                  <span className="truncate">{cat}</span>
                  {money(n)}
                </p>
              ))}
            </div>
          )}
        </>
      )}
    </Panel>
  );
}
