"use client";

import { useState } from "react";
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

export function ModuleRanking({
  metrics,
  cli,
  selected,
  onSelect,
}: {
  metrics: MetricEvent[];
  cli: boolean;
  selected: string;
  onSelect: (module: string) => void;
}) {
  const [type, setType] = useState<EventType>("all");
  const [offset, setOffset] = useState(0);
  const events = byEventType(metrics, type);
  const rows = rank(events, (m) => m.module);
  const size = 8;
  const start = offset >= rows.length ? 0 : offset;
  return (
    <section className={cn(panel, "flex flex-col")}>
      <div className="flex items-center justify-between">
        <h2 className={heading}>Modules</h2>
        {rows.length > size && (
          <div className="flex items-center gap-1 text-xs text-zinc-400">
            {start + 1}–{Math.min(rows.length, start + size)} of {rows.length}
            <button
              type="button"
              className="grid size-8 place-items-center rounded-md hover:bg-zinc-900 disabled:opacity-30"
              disabled={!start}
              aria-label="Previous modules"
              onClick={() => setOffset(start - size)}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              className="grid size-8 place-items-center rounded-md hover:bg-zinc-900 disabled:opacity-30"
              disabled={start + size >= rows.length}
              aria-label="Next modules"
              onClick={() => setOffset(start + size)}
            >
              <ChevronRight size={16} />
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
        {rows.slice(start, start + size).map(({ name, count }) => (
          <button
            key={name}
            type="button"
            aria-pressed={selected === name}
            aria-label={`Filter by ${readableName(name)}, ${count}, ${percent(count, events.length)}`}
            onClick={() => onSelect(selected === name ? "all" : name)}
            className="group flex min-h-10 items-center gap-2 text-[13px]"
          >
            <span className="relative flex h-8 min-w-0 flex-1 items-center rounded-md px-2 group-hover:bg-zinc-900 group-aria-pressed:ring-1 group-aria-pressed:ring-accent">
              <span
                aria-hidden
                className="absolute inset-y-0 left-0 rounded bg-accent/15 group-hover:bg-accent/25"
                style={{ width: percent(count, rows[0].count) }}
              />
              <span className="relative truncate font-medium">
                {readableName(name)}
              </span>
              <ChevronRight
                aria-hidden
                size={14}
                className="ml-auto shrink-0 text-zinc-400 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
              />
            </span>
            <span className="w-11 text-right font-semibold">
              {count.toLocaleString()}
            </span>
            <span className="w-12 text-right text-xs text-zinc-400">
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
function Heatmap({ heatmap }: { heatmap: Report["heatmap"] }) {
  const counts = heatmap.flat();
  const max = Math.max(...counts);
  const [cell, setCell] = useState<number | null>(null);
  const peak = counts.indexOf(max);
  const index = cell ?? peak;
  const hourLabel = (hour: number) => `${String(hour).padStart(2, "0")}:00`;
  return (
    <section className={panel}>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className={heading}>Activity by hour</h2>
        <span className="text-xs text-zinc-400">
          {cell === null ? "Peak · " : ""}
          {days[Math.floor(index / 24)]} {hourLabel(index % 24)} ·{" "}
          {counts[index].toLocaleString()} events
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
        <span />
        {[0, 4, 8, 12, 16, 20].map((h) => (
          <span className="col-span-4" key={h}>
            {String(h).padStart(2, "0")}
            <span className="hidden @md:inline">:00</span>
          </span>
        ))}
        {heatmap.map((row, d) => (
          <div role="row" className="contents" key={days[d]}>
            <span className="leading-4">{days[d]}</span>
            {row.map((count, h) => {
              const description = `${days[d]} ${hourLabel(h)} · ${count} events`;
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
    </section>
  );
}

function Devices({ report }: { report: Report }) {
  const other =
    report.browser.length - report.devices.reduce((n, d) => n + d.value, 0);
  const devices = other
    ? [...report.devices, { name: "Unknown", value: other }]
    : report.devices;
  const colors = ["bg-accent", "bg-accent/60", "bg-accent/30", "bg-zinc-600"];
  return (
    <section className={panel}>
      <h2 className={heading}>Browser devices</h2>
      {!devices.length && (
        <p className="mt-4 text-sm text-zinc-400">No browser activity.</p>
      )}
      <div className="my-5 flex h-3 overflow-hidden rounded-sm" aria-hidden>
        {devices.map(({ name, value }, i) => (
          <span
            key={name}
            className={cn(
              colors[i],
              "border-r border-[var(--surface)] last:border-r-0",
            )}
            style={{ flex: value }}
          />
        ))}
      </div>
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
          <div key={name} className="flex items-center gap-2 py-2 text-[13px]">
            <span className={cn("size-2 rounded-sm", colors[i])} />
            {Icon && <Icon size={15} aria-hidden className="text-zinc-400" />}
            <span className="mr-auto">{name}</span>
            <span className="font-semibold">{value.toLocaleString()}</span>
            <span className="w-14 text-right text-xs text-zinc-400">
              {percent(value, report.browser.length)}
            </span>
          </div>
        );
      })}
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
  const [expanded, setExpanded] = useState(false);
  return (
    <section className={panel}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className={heading}>Recent events</h2>
        {events.length > 5 && (
          <button
            type="button"
            className="min-h-9 text-xs font-medium text-zinc-300 hover:underline"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded
              ? "Show fewer"
              : `Show latest ${Math.min(events.length, 15)}`}
          </button>
        )}
      </div>
      <ul className="divide-y divide-zinc-800 text-[13px]">
        {events.slice(0, expanded ? 15 : 5).map((m) => (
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
                  ? `CLI · ${m.metadata?.status}`
                  : "Admin · API"}
            </span>
            <span className="text-right font-mono text-xs text-zinc-400">
              {m.source === "cli"
                ? `${m.metadata?.duration_ms} ms`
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
  const writes = byEventType(report.commands, "write").length;
  const count = report.commands.length;
  return (
    <section className={panel}>
      <h2 className={heading}>CLI results</h2>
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
  const [view, setView] = useState<"pages" | "actions">("pages");
  return (
    <>
      {!cli && (report.commands.length > 0 || report.writes.length > 0) && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-1 text-[13px] text-zinc-400">
          <span>{report.browser.length.toLocaleString()} browser events</span>
          <span>{report.writes.length.toLocaleString()} admin writes</span>
          {report.commands.length > 0 && (
            <button
              type="button"
              onClick={onCli}
              className="inline-flex min-h-8 items-center gap-1 font-medium text-zinc-100 hover:underline"
            >
              {report.commands.length.toLocaleString()} CLI calls ·{" "}
              {report.summary.failures} failed <ChevronRight size={15} />
            </button>
          )}
        </div>
      )}
      <div className="grid gap-4 @min-[850px]:grid-cols-[minmax(0,1.9fr)_minmax(19rem,1fr)]">
        <Heatmap heatmap={report.heatmap} />
        {cli ? (
          <>
            <Calls report={report} />
            <section className={panel}>
              <h2 className={cn(heading, "mb-2")}>Commands</h2>
              <RankingList
                rows={report.operations}
                total={report.commands.length}
              />
            </section>
            <section className={panel}>
              <h2 className={cn(heading, "mb-2")}>Errors</h2>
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
            <section className={panel}>
              <div className="mb-2 flex gap-5 border-b border-zinc-800">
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
            <section className={panel}>
              <h2 className={cn(heading, "mb-2")}>Traffic sources</h2>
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
