"use client";

import { useRef, useState, type FormEvent } from "react";
import {
  CalendarClock,
  Check,
  Clock3,
  Flag,
  LockKeyhole,
  Repeat2,
  X,
} from "lucide-react";
import Dialog from "@/components/ui/Dialog";
import type { Reminder } from "@/lib/schemas";
import { cn } from "@/lib/utils";
import AlertFields, { type AlertOptions } from "./AlertFields";
import { MAX_ALERT_MINUTES, MAX_ALERT_TIMES } from "./alerts";
import {
  dayLabel,
  localDay,
  localTime,
  inMinutes,
  timeLabel,
  tomorrowMorning,
} from "./schedule";

export const primary =
  "inline-flex items-center justify-center gap-2 rounded-xl min-h-11 px-4 bg-accent hover:bg-accent-hover text-zinc-950 font-semibold text-sm transition-colors disabled:opacity-50";
const input =
  "[html.dark_&]:scheme-dark mt-1.5 block min-h-11 w-full min-w-0 max-w-full rounded-xl border border-zinc-700 bg-zinc-950/70 px-3 py-2 text-base text-zinc-100 placeholder:text-zinc-400 focus:border-accent focus:ring-2 focus:ring-accent/20";
const shortcuts = ["In 15 min", "In 1 hour", "Tomorrow, 9 AM"];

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
  const [repeat, setRepeat] = useState(initial?.repeat ?? "none");
  const [alerts, setAlerts] = useState<AlertOptions>({
    notify: initial?.notify ?? false,
    alert_offsets_minutes: initial?.alert_offsets_minutes,
    repeat_alert_minutes: initial?.repeat_alert_minutes,
    channel_ids: initial?.channel_ids,
  });
  const [invalid, setInvalid] = useState("");
  const unchanged =
    initial && day === localDay(date) && time === localTime(date);
  // Preserve seconds and the original instant during a repeated DST hour.
  const due = unchanged ? date : new Date(day + "T" + time);
  const validDate =
    Number.isFinite(+due) && localDay(due) === day && localTime(due) === time;

  function preset(next: Date) {
    setDay(localDay(next));
    setTime(localTime(next));
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const title = String(fields.get("title")).trim();
    if (!title) {
      setInvalid("Give your reminder a title.");
      titleRef.current?.focus();
      return;
    }
    if (!validDate) {
      setInvalid("Choose a valid local date and time.");
      return;
    }
    const offsets = alerts.alert_offsets_minutes ?? [0];
    // Saving directly from the custom offset field also applies the draft.
    const pending =
      Number(fields.get("customOffset")) * Number(fields.get("offsetUnit"));
    const selected =
      pending && !offsets.includes(pending)
        ? [...offsets, pending].sort((a, b) => a - b)
        : offsets;
    if (
      alerts.notify &&
      (!selected.length ||
        selected.length > MAX_ALERT_TIMES ||
        selected.some(
          (m) => !Number.isInteger(m) || m < 0 || m > MAX_ALERT_MINUTES,
        ))
    ) {
      setInvalid(
        !selected.length
          ? "Choose at least one alert time."
          : "Choose up to ten alert times within one week.",
      );
      return;
    }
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
      repeat,
      completed_at: initial?.completed_at ?? null,
    });
  }
  return (
    <Dialog
      isOpen
      onClose={onClose}
      initialFocusRef={titleRef}
      aria-labelledby="reminder-editor"
      containerClassName="max-sm:items-end max-sm:[padding:0]"
      className="max-w-[55rem] bg-[var(--surface)] max-sm:rounded-none max-sm:border-0"
    >
      <form
        onSubmit={submit}
        onChange={() => setInvalid("")}
        className="flex h-dvh flex-col text-sm text-zinc-200 sm:h-auto sm:max-h-[calc(100dvh-3rem)]"
      >
        <header className="flex shrink-0 items-center gap-3 border-b border-zinc-800 px-5 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6 sm:py-4 [@media(max-height:500px)]:py-1">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
            <CalendarClock size={21} aria-hidden />
          </span>
          <h2
            id="reminder-editor"
            className="text-xl font-semibold tracking-tight text-zinc-50"
          >
            {initial ? "Edit reminder" : "New reminder"}
          </h2>
          <button
            type="button"
            aria-label="Close"
            disabled={busy}
            onClick={onClose}
            className="-mr-2 ml-auto grid size-11 place-items-center rounded-full text-zinc-400 hover:bg-zinc-800/70 hover:text-zinc-100"
          >
            <X size={21} />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain scroll-py-4 sm:flex-auto">
          <fieldset disabled={busy} className="min-w-0">
            <div className="grid md:grid-cols-2">
              <div className="min-w-0 space-y-4 p-5 sm:p-6 lg:p-7">
                <div className="flex items-end gap-2">
                  <label className="min-w-0 flex-1 font-medium">
                    Title
                    <input
                      ref={titleRef}
                      className={cn(input, "font-medium")}
                      name="title"
                      defaultValue={initial?.title}
                      placeholder="Remind me to…"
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
                      "grid size-11 shrink-0 place-items-center rounded-xl border transition-colors",
                      flagged
                        ? "bg-warning/10 border-warning/50 text-warning"
                        : "border-zinc-700 text-zinc-400 hover:bg-zinc-900",
                    )}
                  >
                    <Flag size={18} fill={flagged ? "currentColor" : "none"} />
                  </button>
                </div>
                <label className="block">
                  <span className="flex items-center justify-between font-medium">
                    Notes
                    <span className="inline-flex items-center gap-1 text-xs font-normal text-zinc-400">
                      <LockKeyhole size={12} aria-hidden /> Private
                    </span>
                  </span>
                  <textarea
                    name="notes"
                    defaultValue={initial?.notes}
                    rows={2}
                    maxLength={2000}
                    placeholder="Add details (optional)"
                    className={cn(input, "resize-y")}
                  />
                </label>

                <div className="space-y-2 border-t border-zinc-800 pt-4">
                  <div className="grid grid-cols-[minmax(0,1.22fr)_minmax(0,1fr)] gap-3 font-medium max-[359px]:grid-cols-1">
                    <label className="min-w-0">
                      Date
                      <input
                        type="date"
                        className={cn(input, "px-2")}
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
                        className={cn(input, "px-2")}
                        value={time}
                        onChange={(e) => setTime(e.target.value)}
                        required
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-[1fr_1fr_1.65fr] gap-2">
                    {shortcuts.map((label, i) => (
                      <button
                        type="button"
                        key={label}
                        className="min-h-11 rounded-xl bg-zinc-900 px-1 text-[13px] font-medium text-zinc-300 transition-colors hover:bg-accent/10 hover:text-zinc-100"
                        onClick={() => {
                          setInvalid("");
                          preset(
                            i === 2
                              ? tomorrowMorning(new Date())
                              : inMinutes(new Date(), i === 0 ? 15 : 60),
                          );
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <fieldset className="min-w-0">
                  <legend className="mb-2 flex items-center gap-2 font-medium">
                    <Repeat2 size={17} aria-hidden className="text-zinc-400" />
                    Repeat reminder
                  </legend>
                  <div className="grid grid-cols-3 gap-1 rounded-xl bg-zinc-900 p-1">
                    {(["none", "daily", "weekly"] as const).map(
                      (choice, index) => (
                        <label key={choice} className="relative cursor-pointer">
                          <input
                            className="peer sr-only"
                            type="radio"
                            name="repeat"
                            value={choice}
                            checked={choice === repeat}
                            onChange={() => setRepeat(choice)}
                          />
                          <span className="flex min-h-11 items-center justify-center rounded-lg font-medium text-zinc-400 transition-colors peer-checked:bg-[var(--surface)] peer-checked:text-zinc-50 peer-checked:shadow-sm peer-checked:ring-1 peer-checked:ring-zinc-700/60 peer-focus-visible:outline-2 peer-focus-visible:outline-accent">
                            {["Never", "Daily", "Weekly"][index]}
                          </span>
                        </label>
                      ),
                    )}
                  </div>
                  {repeat !== "none" && (
                    <p className="mt-2 text-xs text-zinc-400">
                      Completing it schedules the next{" "}
                      {repeat === "daily" ? "day" : "week"}.
                    </p>
                  )}
                </fieldset>
              </div>
              <AlertFields
                value={alerts}
                due={validDate ? due : undefined}
                onChange={(value) => {
                  setInvalid("");
                  setAlerts(value);
                }}
                snoozed={!!initial?.original_due_at && !!unchanged}
              />
            </div>
          </fieldset>
        </div>
        <footer className="shrink-0 border-t border-zinc-800 px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-4 [@media(max-height:500px)]:py-1">
          {(invalid || error) && (
            <p role="alert" className="mb-2 text-danger">
              {invalid || error}
            </p>
          )}
          <div className="flex items-center justify-end gap-3">
            {validDate && (
              <p className="mr-auto hidden items-center gap-2 text-sm font-medium text-zinc-300 sm:flex">
                <Clock3 size={16} aria-hidden className="text-zinc-400" />
                {dayLabel(day, localDay(new Date()))} · {timeLabel(due)}
              </p>
            )}
            <button
              type="button"
              disabled={busy}
              className="min-h-11 rounded-xl px-4 font-medium hover:bg-zinc-900"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className={cn(
                primary,
                "max-sm:flex-1 px-5 bg-zinc-50 text-zinc-950 hover:bg-zinc-100",
              )}
            >
              {!busy && <Check aria-hidden size={17} />}
              {busy ? "Saving…" : initial ? "Save changes" : "Add reminder"}
            </button>
          </div>
        </footer>
      </form>
    </Dialog>
  );
}
