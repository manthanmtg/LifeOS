"use client";
import { useMemo } from "react";
import {
  BellOff,
  Check,
  ChevronRight,
  History,
  Pencil,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ModuleChannels } from "@/components/notifications/ModuleChannels";
import { CATEGORY_ICONS, PRIORITY_DOT } from "../constants";
import { capitalize, dueProgressPercent } from "../helpers";
import {
  cadence,
  categoryName,
  dateLabel,
  money,
  statuses,
  type Open,
  type Row,
} from "../schedule";
import type { HistoryEntry, MaintenanceTask } from "../types";
import { button, iconButton, primary } from "./MaintenanceUI";

export const columns =
  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2 px-3 py-3 @4xl:grid-cols-[minmax(0,2.1fr)_1fr_1.2fr_8rem] @4xl:gap-4 @4xl:px-5";
function Identity({ task }: { task: MaintenanceTask }) {
  const p = task.payload;
  const Icon = CATEGORY_ICONS[p.category];
  return (
    <span className="flex min-w-0 items-center gap-3 text-left">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
        <Icon className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="line-clamp-2 text-sm font-semibold [overflow-wrap:anywhere]">
          {p.name}
        </span>
        <span className="mt-1 block truncate text-xs text-zinc-400">
          {categoryName(p.category)} · {cadence(p)}
        </span>
      </span>
    </span>
  );
}
export function TaskCard({ row, open }: { row: Row; open: Open }) {
  const { task, status, closed, remaining, day } = row;
  const p = task.payload;
  const when =
    status === "overdue"
      ? Math.abs(remaining!) + "d overdue"
      : status === "upcoming"
        ? remaining === 1
          ? "Tomorrow"
          : "In " + remaining + " days"
        : statuses[status];
  const details = () => open({ kind: "details", task });
  return (
    <li className={cn(columns, "transition-colors hover:bg-zinc-800/20")}>
      <button
        className="col-span-full min-w-0 rounded-lg hover:underline @4xl:col-span-1"
        onClick={details}
        aria-label={"Details for " + p.name}
      >
        <Identity task={task} />
      </button>
      <div className="hidden text-sm @4xl:block">
        <div className="flex items-center gap-1.5">
          <span
            className={cn("size-1.5 rounded-full", PRIORITY_DOT[p.priority])}
          />
          {capitalize(p.priority)}
        </div>
        <p className="mt-1 text-xs text-zinc-400">
          {p.service_type === "managed"
            ? p.estimated_cost != null
              ? money(p.estimated_cost, p.currency)
              : "Managed"
            : "Self-service"}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-xs @4xl:flex-col @4xl:items-start">
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium",
            status === "overdue"
              ? "bg-danger/10"
              : status === "today"
                ? "bg-warning/15"
                : status === "completed"
                  ? "bg-success/10"
                  : status === "upcoming"
                    ? "bg-accent/10"
                    : "bg-zinc-800/60",
          )}
        >
          {status === "muted" && <BellOff className="size-3.5" />}
          {when}
        </span>
        {(closed ? p.last_completed : day) && (
          <span className="text-zinc-400">
            {dateLabel(closed ? p.last_completed : day)}
          </span>
        )}
      </div>
      <div className="flex items-center justify-end gap-0.5">
        {!closed && (
          <button
            className={cn(
              button,
              "border border-zinc-800 bg-(--surface) px-2.5",
            )}
            onClick={() => open({ kind: "complete", task })}
            aria-label={"Log completion for " + p.name}
          >
            <Check className="size-4 text-success" />
            Log
          </button>
        )}
        <button
          className={iconButton}
          aria-label={"View history and actions for " + p.name}
          onClick={details}
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
    </li>
  );
}
function Service({
  entry,
  currency,
}: {
  entry: HistoryEntry;
  currency: string;
}) {
  return (
    <div className="min-w-0 text-sm [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-2 font-medium">
        <span>{dateLabel(entry.completed_at)}</span>
        {entry.cost != null && <span>{money(entry.cost, currency)}</span>}
      </div>
      {entry.vendor && <p className="mt-1 text-zinc-300">{entry.vendor}</p>}
      {entry.notes && (
        <p className="mt-1 whitespace-pre-wrap text-zinc-400">{entry.notes}</p>
      )}
    </div>
  );
}
export function ServiceLog({
  rows,
  query,
  open,
}: {
  rows: Row[];
  query: string;
  open: Open;
}) {
  const entries = useMemo(() => {
    const term = query.toLowerCase().trim();
    return rows
      .flatMap(({ task, search }) =>
        task.payload.history
          .filter(
            (e) =>
              !term ||
              search.includes(term) ||
              [e.notes, e.vendor].join(" ").toLowerCase().includes(term),
          )
          .map((entry) => ({
            task,
            entry,
            completedAtMs: Date.parse(entry.completed_at),
          })),
      )
      .sort((a, b) => b.completedAtMs - a.completedAtMs);
  }, [rows, query]);
  if (!entries.length)
    return (
      <p className="p-10 text-center text-sm text-zinc-400">
        No matching service records
      </p>
    );
  return (
    <ul className="divide-y divide-zinc-800">
      {entries.map(({ task, entry }) => (
        <li
          key={task._id + entry.id}
          className="grid items-center gap-3 p-4 transition-colors hover:bg-zinc-800/20 @2xl:grid-cols-[1fr_1.3fr]"
        >
          <button
            className="min-w-0 rounded-lg hover:underline"
            onClick={() => open({ kind: "details", task })}
          >
            <Identity task={task} />
          </button>
          <Service entry={entry} currency={task.payload.currency} />
        </li>
      ))}
    </ul>
  );
}
export function Details({ task }: { task: MaintenanceTask }) {
  const p = task.payload;
  const history = [...p.history].sort(
    (a, b) => Date.parse(b.completed_at) - Date.parse(a.completed_at),
  );
  const progress = dueProgressPercent(p.last_completed, p.next_due, new Date());
  const closed = p.status === "completed" || p.status === "skipped";
  const reminderEnabled = !closed && p.reminder_enabled !== false;
  return (
    <>
      <Identity task={task} />
      {p.description && (
        <p className="text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">
          {p.description}
        </p>
      )}
      <dl className="grid grid-cols-2 gap-4 rounded-xl border border-zinc-800 p-4 text-sm">
        {[
          ["Priority", capitalize(p.priority)],
          ["Service", p.service_type === "self" ? "Self-service" : "Managed"],
          ["Last completed", dateLabel(p.last_completed)],
          closed
            ? ["Status", capitalize(p.status)]
            : ["Next due", dateLabel(p.next_due)],
          ["Task reminder", reminderEnabled ? "Enabled for this task" : "Off"],
          [
            "Estimate",
            p.estimated_cost != null
              ? money(p.estimated_cost, p.currency)
              : "—",
          ],
        ].map(([title, value]) => (
          <div key={title}>
            <dt className="mb-1 text-xs text-zinc-400">{title}</dt>
            <dd className="font-medium">{value}</dd>
          </div>
        ))}
        {!closed && p.is_recurring && p.last_completed && p.next_due && (
          <div className="col-span-full">
            <dt className="text-xs text-zinc-400">
              {Math.round(progress)}% of cycle elapsed
            </dt>
            <dd className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full bg-(--series-secondary)"
                style={{ width: progress + "%" }}
              />
            </dd>
          </div>
        )}
      </dl>
      {reminderEnabled && (
        <div>
          <p className="text-xs text-zinc-400">
            {p.next_due
              ? "Delivery depends on your notification settings. Check delivery channels below."
              : "Set a due date to schedule this reminder."}
          </p>
          <ModuleChannels source="maintenance_task" />
        </div>
      )}
      {p.notes && (
        <p className="text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">
          {p.notes}
        </p>
      )}
      {!!p.tags.length && (
        <p className="text-sm text-zinc-400 [overflow-wrap:anywhere]">
          {p.tags.map((tag) => "#" + tag).join(" ")}
        </p>
      )}
      <h3 className="flex items-center gap-2 font-semibold">
        <History className="size-4 text-accent" />
        Service history · {history.length}
      </h3>
      {history.length ? (
        <ul className="divide-y divide-zinc-800">
          {history.map((entry) => (
            <li key={entry.id} className="py-3">
              <Service entry={entry} currency={p.currency} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-zinc-400">No services logged yet.</p>
      )}
    </>
  );
}
export function Actions({ task, open }: { task: MaintenanceTask; open: Open }) {
  return (
    <>
      <button
        type="button"
        className={cn(iconButton, "mr-auto text-danger")}
        onClick={() => open({ kind: "delete", task })}
        aria-label="Delete task"
      >
        <Trash2 className="size-4" />
      </button>
      <button
        type="button"
        className={button}
        onClick={() => open({ kind: "edit", task })}
      >
        <Pencil className="size-4" />
        Edit task
      </button>
      {task.payload.status !== "completed" &&
        task.payload.status !== "skipped" && (
          <button
            type="button"
            className={primary}
            onClick={() => open({ kind: "complete", task })}
          >
            Log service
          </button>
        )}
    </>
  );
}
