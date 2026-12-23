"use client";
import AlertFields, { type AlertOptions } from "./AlertFields";

import { useRef, useState, type FormEvent } from "react";
import { Flag, X } from "lucide-react";
import Dialog from "@/components/ui/Dialog";
import type { Reminder } from "@/lib/schemas";
import { cn } from "@/lib/utils";
import { localDay, localTime, inMinutes, tomorrowMorning } from "./schedule";

export const primary =
  "inline-flex items-center justify-center gap-2 rounded-xl min-h-11 px-4 bg-accent hover:bg-accent-hover text-zinc-950 font-semibold text-sm transition-colors disabled:opacity-50";
const input =
  "[html.dark_&]:scheme-dark mt-1.5 block min-h-11 w-full min-w-0 rounded-xl border border-zinc-700 bg-zinc-900/60 px-3 py-2 text-base sm:text-sm text-zinc-100 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20";

export default function Editor({
  initial,
  date,
  busy,
  error,
  onSave,
  onClose,
}: {
  initial?: Reminder;
  date: Date;
  busy: boolean;
  error: string;
  onSave: (payload: Reminder) => void;
  onClose: () => void;
}) {
  const titleRef = useRef<HTMLInputElement>(null);
  const [day, setDay] = useState(localDay(date));
  const [time, setTime] = useState(localTime(date));
  const [flagged, setFlagged] = useState(initial?.flagged ?? false);
  const [alerts, setAlerts] = useState<AlertOptions>({
    notify: initial?.notify ?? false,
    alert_offsets_minutes: initial?.alert_offsets_minutes,
    repeat_alert_minutes: initial?.repeat_alert_minutes,
    channel_ids: initial?.channel_ids,
  });
  const [invalid, setInvalid] = useState("");
  function preset(next: Date) {
    setDay(localDay(next));
    setTime(localTime(next));
    setInvalid("");
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const title = String(fields.get("title")).trim();
    if (!title) {
      setInvalid("Give your reminder a title.");
      titleRef.current?.focus();
      return;
    }
    const due = new Date(day + "T" + time);
    if (localDay(due) !== day || localTime(due) !== time) {
      setInvalid("Choose a valid local date and time.");
      return;
    }
    const offsets = alerts.alert_offsets_minutes ?? [0];
    // Include an unfinished custom entry on save, even without pressing Add.
    const pending = Number(fields.get("customOffset"));
    const selected =
      pending && !offsets.includes(pending) ? [...offsets, pending] : offsets;
    if (alerts.notify && !selected.length) {
      setInvalid("Choose at least one alert time.");
      return;
    }
    const unchanged =
      initial && day === localDay(date) && time === localTime(date);
    setInvalid("");
    onSave({
      title,
      notes: String(fields.get("notes")).trim(),
      due_at: unchanged ? initial.due_at : due.toISOString(),
      original_due_at: unchanged ? initial.original_due_at : null,
      flagged,
      ...alerts,
      repeat_alert_minutes: alerts.notify
        ? alerts.repeat_alert_minutes
        : initial?.repeat_alert_minutes,
      alert_offsets_minutes: selected.length ? selected : undefined,
      repeat: fields.get("repeat") as Reminder["repeat"],
      completed_at: initial?.completed_at ?? null,
    });
  }
  return (
    <Dialog
      isOpen
      onClose={onClose}
      initialFocusRef={titleRef}
      aria-labelledby="reminder-editor"
      className="max-h-[90dvh] overflow-y-auto"
    >
      <form onSubmit={submit} className="p-5 sm:p-7">
        <div className="flex items-center justify-between mb-4">
          <h2
            id="reminder-editor"
            className="text-xl font-semibold tracking-tight"
          >
            {initial ? "Edit reminder" : "New reminder"}
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="grid size-11 place-items-center rounded-full text-zinc-400 hover:bg-zinc-900"
          >
            <X size={20} />
          </button>
        </div>
        <fieldset
          disabled={busy}
          className="min-w-0 space-y-4 text-sm font-medium text-zinc-300"
        >
          <div className="flex items-end gap-2">
            <label className="flex-1 min-w-0">
              Title
              <input
                ref={titleRef}
                className={input}
                name="title"
                defaultValue={initial?.title}
                placeholder="What should you remember?"
                maxLength={180}
                required
              />
            </label>
            <button
              type="button"
              title="Flag reminder"
              aria-label="Flag reminder"
              aria-pressed={flagged}
              onClick={() => setFlagged(!flagged)}
              className={cn(
                "grid size-11 place-items-center rounded-xl border",
                flagged
                  ? "bg-warning/10 border-warning/40 text-warning"
                  : "border-zinc-700 hover:bg-zinc-900",
              )}
            >
              <Flag size={18} fill={flagged ? "currentColor" : "none"} />
            </button>
          </div>
          <label className="block">
            Notes <span className="text-zinc-400 font-normal">(optional)</span>
            <textarea
              name="notes"
              defaultValue={initial?.notes}
              rows={2}
              maxLength={2000}
              className={input}
            />
          </label>
          <div className="grid grid-cols-[1.25fr_1fr] gap-2">
            <label className="min-w-0">
              Date
              <input
                type="date"
                className={input}
                value={day}
                min="1000-01-01"
                max="9999-12-31"
                onChange={(e) => setDay(e.target.value)}
                required
              />
            </label>
            <label className="min-w-0">
              Time
              <input
                type="time"
                className={input}
                value={time}
                onChange={(e) => setTime(e.target.value)}
                required
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            {["In 15 min", "In 1 hour", "Tomorrow, 9 AM"].map((label, i) => (
              <button
                type="button"
                key={label}
                className="rounded-full bg-zinc-800/70 px-3 min-h-9 hover:text-accent"
                onClick={() =>
                  preset(
                    i === 2
                      ? tomorrowMorning(new Date())
                      : inMinutes(new Date(), i === 0 ? 15 : 60),
                  )
                }
              >
                {label}
              </button>
            ))}
          </div>
          <label className="block">
            Repeat reminder
            <select
              className={input}
              name="repeat"
              defaultValue={initial?.repeat ?? "none"}
            >
              <option value="none">Never</option>
              <option value="daily">Daily after completion</option>
              <option value="weekly">Weekly after completion</option>
            </select>
          </label>
          <AlertFields
            value={alerts}
            onChange={setAlerts}
            snoozed={
              !!initial?.original_due_at &&
              day === localDay(date) &&
              time === localTime(date)
            }
          />
          {(invalid || error) && (
            <p role="alert" className="text-danger">
              {invalid || error}
            </p>
          )}
          <div className="flex justify-end gap-3 pt-4 border-t border-zinc-800">
            <button
              type="button"
              className="px-3 hover:text-zinc-50"
              onClick={onClose}
            >
              Cancel
            </button>
            <button className={primary}>
              {busy ? "Saving…" : initial ? "Save changes" : "Add reminder"}
            </button>
          </div>
        </fieldset>
      </form>
    </Dialog>
  );
}
