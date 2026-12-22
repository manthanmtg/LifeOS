"use client";
import { ModuleChannels } from "@/components/notifications/ModuleChannels";
import { useState, type FormEvent } from "react";
import { CalendarClock, Bell } from "lucide-react";
import { cn } from "@/lib/utils";
import { dueDay } from "@/lib/dashboard/reminders";
import { EMPTY_FORM } from "../constants";
import {
  CATEGORIES,
  PRIORITIES,
  type MaintenancePayload,
  type MaintenanceTask,
} from "../types";
import { capitalize, formatFrequency } from "../helpers";
import {
  categoryName,
  dateLabel,
  logCompletion,
  nextDate,
  type Action,
  type Open,
} from "../schedule";
import { Modal, button, field, label, pair, primary } from "./MaintenanceUI";
import { Actions, Details } from "./TaskCard";

const iso = (day: string) => (day ? new Date(day).toISOString() : undefined);
const optional = (data: FormData, key: string) =>
  String(data.get(key) ?? "").trim() || undefined;
const amount = (data: FormData, key: string) =>
  optional(data, key) ? Number(data.get(key)) : undefined;
const months = [1, 2, 3, 6, 12, 24];

function TaskFields({ p, today }: { p: MaintenancePayload; today: string }) {
  const [managed, setManaged] = useState(p.service_type === "managed");
  const [period, setPeriod] = useState(
    !p.is_recurring
      ? "once"
      : months.includes(p.frequency_months ?? 0)
        ? String(p.frequency_months)
        : p === EMPTY_FORM
          ? "3"
          : "custom",
  );
  const [custom, setCustom] = useState(String(p.frequency_months ?? ""));
  const [last, setLast] = useState(dueDay(p.last_completed) ?? "");
  const [due, setDue] = useState(dueDay(p.next_due) ?? "");
  const interval = period === "custom" ? Number(custom) : Number(period);
  const recurring = period !== "once";
  const automatic = recurring ? nextDate(last, interval) : undefined;
  const [manual, override] = useState(p !== EMPTY_FORM && due !== automatic);
  const closed = p.status === "completed" || p.status === "skipped";
  return (
    <>
      <label className={label}>
        Task name
        <input
          className={field}
          required
          name="name"
          maxLength={200}
          pattern=".*\S.*"
          placeholder="e.g. Replace AC filter"
          defaultValue={p.name}
        />
      </label>
      <div className={pair}>
        <label className={label}>
          Category
          <select className={field} defaultValue={p.category} name="category">
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {categoryName(c)}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          Priority
          <select className={field} defaultValue={p.priority} name="priority">
            {PRIORITIES.map((v) => (
              <option key={v} value={v}>
                {capitalize(v)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <section className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3 sm:p-4">
        <h3 className="flex items-center gap-2 font-semibold">
          <CalendarClock className="size-4 text-accent" />
          Schedule
        </h3>
        <div className={period === "custom" ? pair : ""}>
          <label className={label}>
            Repeat
            <select
              className={field}
              value={period}
              name="period"
              onChange={(e) => setPeriod(e.target.value)}
            >
              <option value="once">One-time</option>
              {months.map((m) => (
                <option key={m} value={m}>
                  {formatFrequency(m)}
                </option>
              ))}
              <option value="custom">Custom interval</option>
            </select>
          </label>
          {period === "custom" && (
            <label className={label}>
              Months
              <input
                type="number"
                name="interval"
                min={1}
                required
                className={field}
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
              />
            </label>
          )}
        </div>
        <div className={pair}>
          <label className={label}>
            Last completed
            <input
              className={cn(field, "max-sm:px-1.5")}
              type="date"
              name="last"
              max={today}
              value={last}
              onChange={(e) => {
                setLast(e.target.value);
                override(false);
              }}
            />
          </label>
          <label className={label}>
            Next due
            <input
              className={cn(field, "max-sm:px-1.5")}
              type="date"
              name="due"
              max="9999-12-31"
              value={!manual && automatic ? automatic : due}
              onChange={(e) => {
                setDue(e.target.value);
                override(true);
              }}
            />
          </label>
        </div>
        {automatic && (
          <div className="text-xs text-zinc-300">
            {manual ? (
              <button
                className="min-h-10 underline"
                type="button"
                onClick={() => override(false)}
              >
                Use calculated date · {dateLabel(automatic)}
              </button>
            ) : (
              "Calculated from the last completion. Edit to reschedule."
            )}
          </div>
        )}
        {closed && (
          <label className="flex min-h-10 items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="reopen"
              className="size-4 accent-accent"
            />
            Reopen {p.status} task
          </label>
        )}
        <label className="flex min-h-10 items-center gap-2 text-sm font-medium">
          <Bell className="size-4" />
          Due date reminders
          <input
            className="ml-auto size-5 accent-accent"
            type="checkbox"
            defaultChecked={p.reminder_enabled !== false}
            name="remind"
          />
        </label>
        <ModuleChannels source="maintenance_task" />
      </section>
      <div className={pair}>
        <label className={label}>
          Service type
          <select
            className={field}
            name="service_type"
            value={managed ? "managed" : "self"}
            onChange={(e) => setManaged(e.target.value === "managed")}
          >
            <option value="self">Self-service</option>
            <option value="managed">Managed service</option>
          </select>
        </label>
        <label className={label}>
          Currency
          <input
            className={cn(field, "uppercase")}
            name="currency"
            required
            maxLength={3}
            pattern="[a-zA-Z]{3}"
            defaultValue={p.currency}
          />
        </label>
        {managed && (
          <label className={label}>
            Estimated cost
            <input
              className={field}
              type="number"
              min="0"
              step="any"
              name="estimate"
              defaultValue={p.estimated_cost}
            />
          </label>
        )}
      </div>
      <details className="border-t border-zinc-800">
        <summary className="cursor-pointer py-3 text-sm font-semibold">
          Description, tags & notes
        </summary>
        <div className="space-y-3">
          <label className={label}>
            Description
            <textarea
              className={cn(field, "py-2")}
              name="description"
              maxLength={1000}
              defaultValue={p.description}
            />
          </label>
          <label className={label}>
            Tags, separated by commas
            <input
              className={field}
              name="tags"
              defaultValue={p.tags.join(", ")}
            />
          </label>
          <label className={label}>
            Notes
            <textarea
              className={cn(field, "py-2")}
              name="notes"
              maxLength={5000}
              defaultValue={p.notes}
            />
          </label>
        </div>
      </details>
    </>
  );
}

function Completion({ p, today }: { p: MaintenancePayload; today: string }) {
  const [day, setDay] = useState(today);
  const next = nextDate(day, p.frequency_months);
  return (
    <>
      <h3 className="text-lg font-semibold [overflow-wrap:anywhere]">
        {p.name}
      </h3>
      <div className={pair}>
        <label className={label}>
          Completion date
          <input
            className={field}
            required
            type="date"
            min={dueDay(p.last_completed)}
            max={today}
            value={day}
            onChange={(e) => setDay(e.target.value)}
            name="date"
          />
        </label>
        <label className={label}>
          Actual cost ({p.currency})
          <input
            className={field}
            type="number"
            step="any"
            min="0"
            defaultValue={p.estimated_cost}
            name="cost"
          />
        </label>
      </div>
      <label className={label}>
        Vendor
        <input className={field} maxLength={200} name="vendor" />
      </label>
      <label className={label}>
        Service notes
        <textarea className={cn(field, "py-2")} maxLength={2000} name="notes" />
      </label>
      <div className="flex items-center gap-2 rounded-xl bg-accent/10 p-3 text-sm">
        <CalendarClock className="size-5 shrink-0 text-accent" />
        {!p.is_recurring
          ? "This one-time task will be marked complete."
          : next
            ? "Next due on " + dateLabel(next)
            : "No next date. Set a repeat interval in Edit task."}
      </div>
    </>
  );
}

function readTask(data: FormData, task?: MaintenanceTask): MaintenancePayload {
  const p = task?.payload ?? EMPTY_FORM;
  const tags = (optional(data, "tags") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (tags.length > 20 || tags.some((t) => t.length > 50))
    throw new Error("Use up to 20 tags with at most 50 characters each.");
  const last = iso(String(data.get("last")));
  const next = iso(String(data.get("due")));
  const period = data.get("period");
  const recurring = period !== "once";
  const interval = recurring
    ? Number(period === "custom" ? data.get("interval") : period)
    : undefined;
  if (recurring && last && !next && !nextDate(last, interval))
    throw new Error("Choose a shorter interval or set the next date.");
  const closed = p.status === "completed" || p.status === "skipped";
  return {
    ...p,
    name: String(data.get("name")).trim(),
    description: optional(data, "description"),
    notes: optional(data, "notes"),
    tags,
    category: data.get("category") as MaintenancePayload["category"],
    priority: data.get("priority") as MaintenancePayload["priority"],
    service_type: data.get("service_type") === "managed" ? "managed" : "self",
    currency: String(data.get("currency")).toUpperCase(),
    estimated_cost: amount(data, "estimate"),
    last_completed:
      dueDay(p.last_completed) === dueDay(last) ? p.last_completed : last,
    next_due: next,
    is_recurring: recurring,
    frequency_months: interval,
    reminder_enabled: data.has("remind"),
    status: closed && !data.has("reopen") ? p.status : "upcoming",
    history:
      !task && last
        ? [{ id: crypto.randomUUID(), completed_at: last }]
        : p.history,
  };
}

const titles = {
  new: "Add task",
  edit: "Edit task",
  complete: "Log service",
  delete: "Delete task?",
  details: "Task details",
};
export default function TaskDialog({
  action,
  open,
  close,
  today,
  saved,
}: {
  action: Action;
  open: Open;
  close: () => void;
  today: string;
  saved: (id: string, task?: MaintenanceTask) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const kind = action.kind;
  const task = action.kind === "new" ? undefined : action.task;
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || kind === "details") return;
    setBusy(true);
    setError("");
    try {
      const data = new FormData(e.currentTarget);
      const payload =
        kind === "delete"
          ? undefined
          : kind === "complete" && task
            ? logCompletion(task.payload, {
                id: crypto.randomUUID(),
                completed_at: new Date(String(data.get("date"))).toISOString(),
                cost: amount(data, "cost"),
                vendor: optional(data, "vendor"),
                notes: optional(data, "notes"),
              })
            : readTask(data, task);
      const response = await fetch(
        task ? "/api/content/" + task._id : "/api/content",
        kind === "delete"
          ? { method: "DELETE" }
          : {
              method: task ? "PUT" : "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(
                task
                  ? { payload }
                  : {
                      module_type: "maintenance_task",
                      is_public: false,
                      payload,
                    },
              ),
            },
      );
      const result = await response.json();
      if (!response.ok || !result.data)
        throw new Error(
          result.error || "Could not save changes. Please try again.",
        );
      if (!task && !result.data._id)
        throw new Error("Missing task ID. Refresh to check your tasks.");
      if (task && !payload) saved(task._id);
      else if (task && payload) saved(task._id, { ...task, payload });
      else saved(result.data._id, result.data);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not save changes. Please try again.",
      );
      setBusy(false);
    }
  }
  return (
    <Modal
      title={titles[kind]}
      close={close}
      error={error}
      busy={busy}
      submit={submit}
      footer={
        kind === "details" && task ? (
          <Actions task={task} open={open} />
        ) : (
          <>
            <button
              type="button"
              className={button}
              onClick={close}
              disabled={busy}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className={
                kind === "delete"
                  ? cn(button, "bg-danger/15 text-danger hover:bg-danger/20")
                  : primary
              }
            >
              {busy
                ? "Saving…"
                : kind === "delete"
                  ? "Delete task"
                  : kind === "complete"
                    ? "Save service"
                    : kind === "edit"
                      ? "Save changes"
                      : "Create task"}
            </button>
          </>
        )
      }
    >
      {kind === "details" && task ? (
        <Details task={task} />
      ) : kind === "delete" && task ? (
        <p className="[overflow-wrap:anywhere]">
          Delete <strong>{task.payload.name}</strong> and its service history?
          This cannot be undone.
        </p>
      ) : kind === "complete" && task ? (
        <Completion p={task.payload} today={today} />
      ) : (
        <TaskFields p={task?.payload ?? EMPTY_FORM} today={today} />
      )}
    </Modal>
  );
}
