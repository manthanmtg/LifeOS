"use client";

import { useId, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Monitor,
  Smartphone,
  Tablet,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  byEventType,
  operationName,
  isBrowser,
  rank,
  readableName,
  type EventType,
  type MetricEvent,
  type Report,
} from "./analytics";

const panel =
  "min-w-0 rounded-xl border border-zinc-800 bg-[var(--surface)] p-4 @2xl:p-5";
const heading = "font-semibold tracking-tight";
const tab =
  "min-h-9 border-b-2 border-transparent text-[13px] font-medium text-zinc-400 hover:text-zinc-100 aria-pressed:border-accent aria-pressed:text-zinc-50";
const percent = (count: number, total: number) =>
  `${((100 * count) / total).toFixed(1)}%`;
const formatEventCount = (count: number) =>
  `${count.toLocaleString()} ${count === 1 ? "event" : "events"}`;

export function ModuleRanking({
  metrics,
  cli,
  selected,
  onSelect,
  day,
}: {
  metrics: MetricEvent[];
  cli: boolean;
  selected: string;
  day?: string;
  onSelect: (module: string) => void;
}) {
  const headingId = useId();
  const [type, setType] = useState<EventType>("all");
  const [offset, setOffset] = useState(0);
  const events = byEventType(metrics, type);
  const rows = rank(events, (m) => m.module);
  const size = 7;
  const start = offset >= rows.length ? 0 : offset;
  return (
    <section aria-labelledby={headingId} className={cn(panel, "flex flex-col")}>
      <div className="flex items-center justify-between">
        <h2 id={headingId} className={heading}>
          Modules
          {day && (
            <span className="ml-2 text-xs font-normal text-zinc-400">
              {day}
            </span>
          )}
        </h2>
        {rows.length > size && (
          <div className="flex items-center gap-1 text-xs text-zinc-400">
            <span aria-live="polite">
              {start + 1}–{Math.min(rows.length, start + size)} of {rows.length}
            </span>
            <button
              type="button"
              className="grid size-8 place-items-center rounded-md hover:bg-zinc-900 disabled:opacity-30"
              disabled={!start}
              aria-label="Previous modules"
              onClick={() => setOffset(start - size)}
            >
              <ChevronLeft size={16} aria-hidden />
            </button>
            <button
              type="button"
              className="grid size-8 place-items-center rounded-md hover:bg-zinc-900 disabled:opacity-30"
              disabled={start + size >= rows.length}
              aria-label="Next modules"
              onClick={() => setOffset(start + size)}
            >
              <ChevronRight size={16} aria-hidden />
            </button>
          </div>
        )}
      </div>
      <div
        role="group"
        aria-label="Module ranking by event type"
        className="mb-2 flex gap-5 border-b border-zinc-800"
      >
        {(cli
          ? ([
              ["all", "All calls"],
              ["read", "Reads"],
              ["write", "Writes"],
            ] as const)
          : ([
              ["all", "All events"],
              ["views", "Visits"],
              ["actions", "Actions"],
            ] as const)
        ).map(([id, label]) => (
          <button
            key={id}
            className={tab}
            type="button"
            onClick={() => {
              setOffset(0);
              setType(id);
            }}
            aria-pressed={id === type}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="flex flex-1 flex-col gap-0.5">
        {rows.slice(start, start + size).map(({ name, count }, index) => (
          <button
            key={name}
            type="button"
            aria-pressed={selected === name}
            aria-label={`Filter by ${readableName(name)}, ${count}, ${percent(count, events.length)}`}
            onClick={() => onSelect(selected === name ? "all" : name)}
            className="group grid min-h-11 grid-cols-[1rem_1fr_auto_3rem] items-center gap-x-2 rounded-md px-1 text-left text-[13px] hover:bg-zinc-900 aria-pressed:bg-accent/10"
          >
            <span className="text-xs text-zinc-400">{start + index + 1}</span>
            <span className="relative min-w-0">
              <span className="flex items-center gap-1 font-medium">
                <span className="truncate">{readableName(name)}</span>
                <ChevronRight
                  size={13}
                  aria-hidden
                  className="shrink-0 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 group-aria-pressed:opacity-100"
                />
              </span>
              <span
                className="mt-1 block h-1 rounded-full bg-zinc-900 group-hover:bg-zinc-800"
                aria-hidden
              >
                <span
                  className="block h-full min-w-px rounded-full bg-accent"
                  style={{ width: percent(count, rows[0].count) }}
                />
              </span>
            </span>
            <span className="min-w-10 text-right font-semibold">
              {count.toLocaleString()}
            </span>
            <span className="text-right text-xs text-zinc-400">
              {percent(count, events.length)}
            </span>
          </button>
        ))}
        {!rows.length && (
          <p className="py-6 text-sm text-zinc-400">
            No{" "}
            {type === "views"
              ? "visits"
              : type === "read"
                ? "reads"
                : type === "write"
                  ? "writes"
                  : type === "actions"
                    ? "actions"
                    : "events"}{" "}
            in this period.
          </p>
        )}
      </div>
    </section>
  );
}

const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
function HourlyBars({ report }: { report: Report }) {
  const headingId = useId();
  const { date, displayDate } = report.daily[0];
  const counts = report.heatmap[new Date(date).getDay()];
  const max = Math.max(...counts);
  const [active, setActive] = useState<number | null>(null);
  const index = active ?? counts.indexOf(max);
  return (
    <section aria-labelledby={headingId} className={panel}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={headingId} className={heading}>
          Activity on {displayDate}
        </h2>
        <span className="text-xs text-zinc-400" aria-live="polite">
          {active === null ? "Peak · " : ""}
          {String(index).padStart(2, "0")}:00 ·{" "}
          {formatEventCount(counts[index])}
        </span>
      </div>
      <div
        className="mt-4 grid h-36 grid-cols-24 items-end gap-1 border-b border-zinc-800"
        onMouseLeave={() => setActive(null)}
        role="slider"
        aria-label="Hour of day"
        aria-valuemin={0}
        aria-valuemax={23}
        aria-valuenow={index}
        aria-valuetext={`${index}:00 · ${formatEventCount(counts[index])}`}
        tabIndex={0}
        onBlur={() => setActive(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            setActive(
              Math.min(
                23,
                Math.max(0, index + (e.key === "ArrowLeft" ? -1 : 1)),
              ),
            );
          }
        }}
      >
        {counts.map((count, hour) => (
          <span
            key={hour}
            className="flex h-full items-end"
            onPointerDown={() => setActive(hour)}
            onPointerEnter={() => setActive(hour)}
          >
            <span
              className={cn(
                "w-full min-h-0.5 rounded-t-sm",
                hour === index ? "bg-accent" : "bg-accent/40",
              )}
              style={{ height: percent(count, max) }}
            />
          </span>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-6 text-xs text-zinc-400">
        {["00", "04", "08", "12", "16", "20"].map((h) => (
          <span key={h}>{h}:00</span>
        ))}
      </div>
    </section>
  );
}

function Heatmap({ heatmap }: { heatmap: Report["heatmap"] }) {
  const headingId = useId();
  const counts = heatmap.flat();
  const max = Math.max(...counts);
  const [cell, setCell] = useState<number | null>(null);
  const peak = counts.indexOf(max);
  const index = cell ?? peak;
  const hourLabel = (hour: number) => `${String(hour).padStart(2, "0")}:00`;
  return (
    <section aria-labelledby={headingId} className={panel}>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={headingId} className={heading}>
          Activity by hour
        </h2>
        <span className="text-xs text-zinc-400" aria-live="polite">
          {cell === null ? "Peak · " : ""}
          {days[Math.floor(index / 24)]} {hourLabel(index % 24)} ·{" "}
          {formatEventCount(counts[index])}
        </span>
      </div>
      <div
        className="grid grid-cols-[1.8rem_repeat(24,minmax(0,1fr))] gap-[2px] text-xs text-zinc-400 @2xl:gap-1"
        role="grid"
        aria-label="Events by weekday and hour"
        tabIndex={0}
        aria-activedescendant={`hour-${index}`}
        onFocus={() => setCell(index)}
        onBlur={() => setCell(null)}
        onKeyDown={(e) => {
          if (e.key === "Home") {
            e.preventDefault();
            setCell(Math.floor(index / 24) * 24);
            return;
          }
          if (e.key === "End") {
            e.preventDefault();
            setCell(Math.floor(index / 24) * 24 + 23);
            return;
          }
          const moves: Record<string, number> = {
            ArrowUp: -24,
            ArrowDown: 24,
            ArrowLeft: -1,
            ArrowRight: 1,
          };
          const step = moves[e.key];
          if (!step) return;
          e.preventDefault();
          setCell(Math.max(0, Math.min(counts.length - 1, index + step)));
        }}
        onMouseLeave={() => setCell(null)}
      >
        <div role="row" className="contents">
          <span role="columnheader">
            <span className="sr-only">Day</span>
          </span>
          {[0, 4, 8, 12, 16, 20].map((h) => (
            <span
              role="columnheader"
              aria-colspan={4}
              className="col-span-4"
              key={h}
            >
              {String(h).padStart(2, "0")}
              <span className="hidden @md:inline">:00</span>
            </span>
          ))}
        </div>
        {heatmap.map((row, d) => (
          <div role="row" className="contents" key={days[d]}>
            <span role="rowheader" className="leading-4">
              {days[d]}
            </span>
            {row.map((count, h) => {
              const description = `${days[d]} ${hourLabel(h)} · ${formatEventCount(count)}`;
              return (
                <span
                  key={h}
                  id={`hour-${d * 24 + h}`}
                  role="gridcell"
                  aria-label={description}
                  title={description}
                  onPointerEnter={() => setCell(d * 24 + h)}
                  onPointerDown={() => setCell(d * 24 + h)}
                  className={cn(
                    "h-4 rounded-[2px] bg-zinc-900",
                    cell === d * 24 + h && "outline outline-zinc-300",
                  )}
                  style={
                    count
                      ? {
                          backgroundColor: `color-mix(in srgb, var(--accent) ${12 + 88 * Math.sqrt(count / max)}%, var(--surface))`,
                        }
                      : undefined
                  }
                />
              );
            })}
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-end gap-1 text-xs text-zinc-400">
        Less{" "}
        {[0, 0.2, 0.4, 0.6, 0.8, 1].map((n) => (
          <span
            key={n}
            aria-hidden
            className="size-3 rounded-[2px] bg-zinc-900"
            style={
              n
                ? {
                    backgroundColor: `color-mix(in srgb, var(--accent) ${n * 100}%, var(--surface))`,
                  }
                : undefined
            }
          />
        ))}{" "}
        More
      </div>
    </section>
  );
}

function Devices({ report }: { report: Report }) {
  const headingId = useId();
  const other =
    report.browser.length - report.devices.reduce((n, d) => n + d.value, 0);
  const devices = other
    ? [...report.devices, { name: "Unknown", value: other }]
    : report.devices;
  const colors = [
    "var(--accent)",
    "var(--success)",
    "var(--warning)",
    "var(--zinc-600)",
  ];
  const total = report.browser.length;
  return (
    <section
      aria-labelledby={headingId}
      className={cn(panel, "@container/devices flex flex-col")}
    >
      <h2 id={headingId} className={heading}>
        Browser devices
      </h2>
      {!devices.length ? (
        <p className="mt-4 text-sm text-zinc-400">No browser activity.</p>
      ) : (
        <div className="flex flex-1 flex-wrap items-center justify-center gap-4 py-3">
          <div
            className="relative grid size-24 place-items-center @[340px]/devices:size-32"
            aria-hidden
          >
            <svg
              viewBox="0 0 100 100"
              className="absolute inset-0 size-full -rotate-90"
            >
              {devices.map(({ name, value }, i) => {
                const start =
                  (devices.slice(0, i).reduce((n, d) => n + d.value, 0) * 100) /
                  total;
                const share = (100 * value) / total;
                const gap = devices.length > 1 ? Math.min(1, share * 0.15) : 0;
                return (
                  <circle
                    key={name}
                    cx="50"
                    cy="50"
                    r="43"
                    fill="none"
                    pathLength="100"
                    strokeWidth="12"
                    stroke={colors[i]}
                    strokeDasharray={`${share - gap} ${100 - share + gap}`}
                    strokeDashoffset={-start}
                  />
                );
              })}
            </svg>
            <div className="text-center">
              <p className="font-semibold tracking-tight @[340px]/devices:text-xl">
                {total.toLocaleString()}
              </p>
              <p className="text-xs text-zinc-400">Events</p>
            </div>
          </div>
          <div className="min-w-36 flex-1">
            {devices.map(({ name, value }, i) => {
              const Icon =
                name === "Desktop"
                  ? Monitor
                  : name === "Mobile"
                    ? Smartphone
                    : name === "Tablet"
                      ? Tablet
                      : null;
              return (
                <div
                  key={name}
                  className="flex items-center gap-2 py-2 text-[13px]"
                >
                  <span
                    aria-hidden
                    className="size-2 shrink-0 rounded-sm"
                    style={{ backgroundColor: colors[i] }}
                  />
                  {Icon && (
                    <Icon
                      size={15}
                      aria-hidden
                      className="hidden text-zinc-400 @[340px]/devices:block"
                    />
                  )}
                  <span className="mr-auto">{name}</span>
                  <span className="font-semibold">
                    {value.toLocaleString()}
                  </span>
                  <span className="min-w-11 text-right text-xs text-zinc-400">
                    {percent(value, report.browser.length)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}

function RankingList({
  rows,
  total,
}: {
  rows: Report["pages"];
  total: number;
}) {
  return (
    <ul className="divide-y divide-zinc-800/70 text-[13px]">
      {rows.slice(0, 10).map(({ name, count }) => (
        <li key={name} className="flex items-baseline gap-2 py-2">
          <span className="mr-auto wrap-anywhere">{name}</span>
          <span className="font-medium">{count.toLocaleString()}</span>
          <span className="w-14 shrink-0 text-right text-xs text-zinc-400">
            {percent(count, total)}
          </span>
        </li>
      ))}
      {!rows.length && (
        <li className="py-4 text-zinc-400">No data available.</li>
      )}
    </ul>
  );
}

function EventLog({ events }: { events: MetricEvent[] }) {
  const headingId = useId();
  const [offset, setOffset] = useState(0);
  const pageSize = 10;
  const start = offset >= events.length ? 0 : offset;
  return (
    <section aria-labelledby={headingId} className={panel}>
      <div className="mb-3 flex items-center justify-between">
        <h2 id={headingId} className={heading}>
          Recent events
        </h2>
        {events.length > pageSize && (
          <div className="flex items-center gap-1 text-xs text-zinc-400">
            <span aria-live="polite">
              {start + 1}–{Math.min(events.length, start + pageSize)} of{" "}
              {events.length.toLocaleString()}
            </span>
            <button
              type="button"
              className="grid size-9 place-items-center rounded-md hover:bg-zinc-900 disabled:opacity-30"
              disabled={!start}
              aria-label="Newer events"
              onClick={() => setOffset(start - pageSize)}
            >
              <ChevronLeft size={16} aria-hidden />
            </button>
            <button
              type="button"
              className="grid size-9 place-items-center rounded-md hover:bg-zinc-900 disabled:opacity-30"
              disabled={start + pageSize >= events.length}
              aria-label="Older events"
              onClick={() => setOffset(start + pageSize)}
            >
              <ChevronRight size={16} aria-hidden />
            </button>
          </div>
        )}
      </div>
      <ul className="divide-y divide-zinc-800 text-[13px]">
        {events.slice(start, start + pageSize).map((m) => (
          <li
            key={m._id}
            className="grid grid-cols-2 items-center gap-x-3 gap-y-1 py-3 wrap-anywhere @3xl:grid-cols-[1fr_1.3fr_2fr_1fr_1fr]"
          >
            <time className="text-xs text-zinc-400" dateTime={m.timestamp}>
              {new Date(m.timestamp).toLocaleString([], {
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
              })}
            </time>
            <span className="text-right font-medium @3xl:text-left">
              {operationName(m)}
            </span>
            <span className="col-span-2 font-mono text-xs text-zinc-300 @3xl:col-span-1">
              {m.source === "cli"
                ? String(m.metadata?.error_code ?? "Success")
                : m.source === "api"
                  ? String(m.metadata?.resource ?? m.module)
                  : m.path}
            </span>
            <span className="text-xs text-zinc-400">
              {isBrowser(m)
                ? `${m.is_admin ? "Admin" : "Public"} · ${readableName(m.device_type)}`
                : m.source === "cli"
                  ? m.metadata?.status != null
                    ? `CLI · ${m.metadata.status}`
                    : "CLI"
                  : "Admin · API"}
            </span>
            <span className="text-right font-mono text-xs text-zinc-400">
              {m.source === "cli"
                ? typeof m.metadata?.duration_ms === "number" &&
                  Number.isFinite(m.metadata.duration_ms)
                  ? `${m.metadata.duration_ms} ms`
                  : "—"
                : m.session_id
                  ? `#${m.session_id}`
                  : ""}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Calls({ report }: { report: Report }) {
  const headingId = useId();
  const writes = report.summary.cliWrites;
  const count = report.commands.length;
  return (
    <section aria-labelledby={headingId} className={panel}>
      <h2 id={headingId} className={heading}>
        CLI results
      </h2>
      <dl className="mt-4 space-y-3 text-sm">
        {[
          ["Reads", count - writes],
          ["Writes", writes],
          ["Successful", count - report.summary.failures],
          ["Failed", report.summary.failures],
        ].map(([title, value]) => (
          <div className="flex justify-between" key={title}>
            <dt className="text-zinc-400">{title}</dt>
            <dd className="font-semibold">{value.toLocaleString()}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function Breakdowns({
  report,
  cli,
  onCli,
}: {
  report: Report;
  cli: boolean;
  onCli: () => void;
}) {
  const commandsHeadingId = useId();
  const errorsHeadingId = useId();
  const sourcesHeadingId = useId();
  const [view, setView] = useState<"pages" | "actions">(
    report.visits.length ? "pages" : "actions",
  );
  return (
    <>
      {!cli && (report.commands.length > 0 || report.writes.length > 0) && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-1 text-[13px] text-zinc-400">
          <span>
            {report.browser.length.toLocaleString()} browser event
            {report.browser.length === 1 ? "" : "s"}
          </span>
          <span>
            {report.writes.length.toLocaleString()} admin write
            {report.writes.length === 1 ? "" : "s"}
          </span>
          {report.commands.length > 0 && (
            <button
              type="button"
              onClick={onCli}
              className="inline-flex min-h-8 items-center gap-1 font-medium text-zinc-100 hover:underline"
            >
              {report.commands.length.toLocaleString()} CLI call
              {report.commands.length === 1 ? "" : "s"} ·{" "}
              {report.summary.failures} failed{" "}
              <ChevronRight size={15} aria-hidden />
            </button>
          )}
        </div>
      )}
      <div className="grid gap-4 @min-[850px]:grid-cols-[minmax(0,1.9fr)_minmax(19rem,1fr)]">
        {report.daily.length === 1 ? (
          <HourlyBars report={report} />
        ) : (
          <Heatmap heatmap={report.heatmap} />
        )}
        {cli ? (
          <>
            <Calls report={report} />
            <section aria-labelledby={commandsHeadingId} className={panel}>
              <h2 id={commandsHeadingId} className={cn(heading, "mb-2")}>
                Commands
              </h2>
              <RankingList
                rows={report.operations}
                total={report.commands.length}
              />
            </section>
            <section aria-labelledby={errorsHeadingId} className={panel}>
              <h2 id={errorsHeadingId} className={cn(heading, "mb-2")}>
                Errors
              </h2>
              {report.errors.length ? (
                <RankingList
                  rows={report.errors}
                  total={report.commands.length}
                />
              ) : (
                <p className="mt-4 text-sm text-zinc-400">No failed calls.</p>
              )}
            </section>
          </>
        ) : (
          <>
            <Devices report={report} />
            <section
              aria-label={
                view === "pages" ? "Top pages" : "Events by module and action"
              }
              className={panel}
            >
              <div
                role="group"
                aria-label="Breakdown ranking view"
                className="mb-2 flex gap-5 border-b border-zinc-800"
              >
                <button
                  type="button"
                  className={tab}
                  aria-pressed={view === "pages"}
                  onClick={() => setView("pages")}
                >
                  Top pages
                </button>
                <button
                  type="button"
                  className={tab}
                  aria-pressed={view === "actions"}
                  onClick={() => setView("actions")}
                >
                  Events by module and action
                </button>
              </div>
              <RankingList
                rows={report[view]}
                total={
                  view === "pages" ? report.visits.length : report.actionCount
                }
              />
            </section>
            <section aria-labelledby={sourcesHeadingId} className={panel}>
              <h2 id={sourcesHeadingId} className={cn(heading, "mb-2")}>
                Traffic sources
              </h2>
              <RankingList
                rows={report.channels}
                total={report.visits.length}
              />
              {report.domains.length > 0 && (
                <>
                  <h3 className="mb-2 mt-5 text-sm font-semibold">
                    Referring domains
                  </h3>
                  <RankingList
                    rows={report.domains.slice(0, 8)}
                    total={report.visits.length}
                  />
                </>
              )}
            </section>
          </>
        )}
      </div>
      <EventLog events={report.events} />
    </>
  );
}
