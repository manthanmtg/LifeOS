"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlarmClock,
  Bell,
  Check,
  ChevronRight,
  Clock3,
  Plus,
  Repeat2,
  X,
} from "lucide-react";
import { ModuleChannels } from "@/components/notifications/ModuleChannels";
import type { Reminder } from "@/lib/schemas";
import { cn } from "@/lib/utils";
import { duration, MAX_ALERT_MINUTES, MAX_ALERT_TIMES } from "./alerts";
import { localDay, timeLabel } from "./schedule";

const presets = [5, 10, 15, 30, 60, 1440];
const intervals = [5, 10, 15, 30, 60, 120, 1440];
const input =
  "min-h-11 w-full min-w-0 rounded-xl border border-zinc-700 bg-[var(--surface)] px-3 py-2 text-base text-zinc-100 focus:border-accent";
const quickAlerts = [
  { icon: Clock3, label: "At due time", offsets: [0] },
  {
    icon: AlarmClock,
    label: "10 min before and at due time",
    offsets: [0, 10],
  },
  {
    icon: Repeat2,
    label: "At due time, then every 5 min",
    offsets: [0],
    repeat: 5,
  },
];

export type AlertOptions = Pick<
  Reminder,
  "notify" | "alert_offsets_minutes" | "repeat_alert_minutes" | "channel_ids"
>;

export default function AlertFields({
  value,
  onChange,
  snoozed,
  due,
}: {
  value: AlertOptions;
  onChange: (value: AlertOptions) => void;
  snoozed: boolean;
  due?: Date;
}) {
  const [custom, setCustom] = useState<string | null>(null);
  const [unit, setUnit] = useState(1);
  const [repeat, setRepeat] = useState(() => {
    const minutes = value.repeat_alert_minutes;
    return !minutes
      ? ""
      : intervals.includes(minutes)
        ? String(minutes)
        : "custom";
  });
  const panel = useRef<HTMLElement>(null);
  const alertSwitch = useRef<HTMLInputElement>(null);
  const customButton = useRef<HTMLButtonElement>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!value.notify) return;
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, [value.notify]);
  const offsets = value.alert_offsets_minutes ?? [0];
  const full = offsets.length >= MAX_ALERT_TIMES;
  const customMinutes = Number(custom) * unit;
  const canAdd =
    !full &&
    Number.isInteger(Number(custom)) &&
    customMinutes > 0 &&
    customMinutes <= MAX_ALERT_MINUTES &&
    !offsets.includes(customMinutes);
  const before = Array.from(
    new Set([...presets, ...offsets.filter(Boolean)]),
  ).sort((a, b) => a - b);

  function toggle(minutes: number) {
    const next = offsets.includes(minutes)
      ? offsets.filter((m) => m !== minutes)
      : [...offsets, minutes].sort((a, b) => a - b);
    onChange({ ...value, alert_offsets_minutes: next });
  }
  function addCustom() {
    if (!canAdd) return;
    toggle(customMinutes);
    setCustom(null);
    customButton.current?.focus();
  }
  function preview(minutes: number) {
    if (!due || snoozed) return;
    const at = new Date(+due - minutes * 60000);
    return localDay(at) === localDay(due)
      ? timeLabel(at)
      : at.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }
  const chosen = canAdd ? [...offsets, customMinutes] : offsets;
  const missed = due
    ? chosen.filter((m) => m > 0 && +due - m * 60000 < now).length
    : 0;
  return (
    <section
      ref={panel}
      aria-labelledby="reminder-alerts"
      className="min-w-0 border-t border-zinc-800 bg-zinc-950/80 p-5 sm:p-6 md:border-l md:border-t-0 lg:p-7"
    >
      <label className="relative flex min-h-11 cursor-pointer items-center gap-2">
        <Bell
          size={19}
          aria-hidden
          className={value.notify ? "text-accent" : "text-zinc-400"}
        />
        <span
          className="text-base font-semibold tracking-tight text-zinc-50"
          id="reminder-alerts"
        >
          Reminder alerts
        </span>
        <input
          ref={alertSwitch}
          type="checkbox"
          className="peer absolute inset-y-0 right-0 h-full w-11 cursor-pointer opacity-0"
          checked={value.notify}
          onChange={(e) => {
            setNow(Date.now());
            onChange({ ...value, notify: e.target.checked });
            if (
              e.target.checked &&
              window.matchMedia?.("(width < 48rem)").matches
            ) {
              requestAnimationFrame(() =>
                panel.current?.scrollIntoView?.({ block: "start" }),
              );
            }
          }}
        />
        <span
          aria-hidden
          className="ml-auto flex h-6 w-11 shrink-0 items-center rounded-full bg-zinc-600 p-[3px] transition-colors after:size-[18px] after:rounded-full after:bg-zinc-950 after:shadow-sm after:transition-transform peer-checked:bg-accent peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent"
        />
      </label>
      {!value.notify ? (
        <>
          <p className="text-sm leading-relaxed text-zinc-400">
            Alerts are off. Turn them on to send the title and due time to your
            channels.
          </p>
          {!snoozed && (
            <div className="mt-6 hidden md:block">
              <p className="mb-3 font-medium">Turn on with a preset</p>
              <div className="space-y-2">
                {quickAlerts.map(({ icon: Icon, label, offsets, repeat }) => (
                  <button
                    type="button"
                    key={label}
                    onClick={() => {
                      alertSwitch.current?.focus({ preventScroll: true });
                      setCustom(null);
                      setRepeat(repeat ? String(repeat) : "");
                      setNow(Date.now());
                      onChange({
                        ...value,
                        notify: true,
                        alert_offsets_minutes: offsets,
                        repeat_alert_minutes: repeat,
                      });
                    }}
                    className="flex w-full items-center gap-3 rounded-xl border border-zinc-800 bg-[var(--surface)] p-3 text-left font-medium text-zinc-200 transition-colors hover:border-accent/60 hover:text-zinc-50"
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent/10 text-accent">
                      <Icon size={18} aria-hidden />
                    </span>
                    {label}
                    <ChevronRight
                      className="ml-auto shrink-0 text-zinc-400"
                      size={16}
                      aria-hidden
                    />
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          <p className="text-[13px] leading-5 text-zinc-400">
            Shares the title and due time. Notes stay private.
          </p>
          <div className="mt-3 border-y border-zinc-800 py-1">
            <button
              type="button"
              aria-label="At due time"
              aria-describedby={due ? "reminder-due-preview" : undefined}
              aria-pressed={offsets.includes(0)}
              disabled={full && !offsets.includes(0)}
              onClick={() => toggle(0)}
              className="flex min-h-11 w-full items-center gap-2 font-medium disabled:opacity-50"
            >
              <span
                className={cn(
                  "grid size-5 place-items-center rounded-md border",
                  offsets.includes(0)
                    ? "border-accent bg-accent text-zinc-950"
                    : "border-zinc-600",
                )}
              >
                {offsets.includes(0) && (
                  <Check aria-hidden size={15} strokeWidth={3} />
                )}
              </span>
              At due time
              {due && (
                <span
                  id="reminder-due-preview"
                  className="ml-auto text-[13px] tabular-nums text-zinc-400"
                >
                  {timeLabel(due)}
                </span>
              )}
            </button>
          </div>
          <div role="group" aria-labelledby="reminder-before">
            <div className="flex items-center justify-between gap-2">
              <span id="reminder-before" className="font-medium">
                Before due time
              </span>
              <button
                type="button"
                ref={customButton}
                className="inline-flex min-h-11 items-center gap-1 rounded-md px-1 font-medium text-zinc-300 hover:text-accent disabled:opacity-50"
                aria-expanded={custom !== null}
                disabled={full && custom === null}
                onClick={() => {
                  setUnit(1);
                  setCustom(custom === null ? "" : null);
                }}
              >
                {custom === null ? (
                  <Plus size={15} aria-hidden />
                ) : (
                  <X size={15} aria-hidden />
                )}
                Custom
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {before.map((minutes) => {
                const selected = offsets.includes(minutes);
                const hint = preview(minutes);
                return (
                  <button
                    type="button"
                    key={minutes}
                    aria-label={duration(minutes) + " before"}
                    aria-describedby={
                      hint ? `reminder-preview-${minutes}` : undefined
                    }
                    aria-pressed={selected}
                    disabled={!selected && full}
                    onClick={() => toggle(minutes)}
                    className={cn(
                      "relative flex min-h-12 flex-col items-center justify-center rounded-xl border px-1 py-1.5 text-[13px] font-semibold tabular-nums transition-colors disabled:opacity-50",
                      selected
                        ? "border-accent bg-accent/10 text-zinc-50 ring-1 ring-inset ring-accent/20"
                        : "border-zinc-700/80 bg-[var(--surface)] text-zinc-200 hover:border-accent/70",
                    )}
                  >
                    {selected && (
                      <Check
                        aria-hidden
                        size={13}
                        strokeWidth={3}
                        className="absolute right-1 top-1 text-accent"
                      />
                    )}
                    <span className="px-2">{duration(minutes)}</span>
                    {hint && (
                      <span
                        id={`reminder-preview-${minutes}`}
                        className="text-xs font-normal text-zinc-400"
                      >
                        {hint}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {custom !== null && (
              <div className="mt-3">
                <label
                  className="mb-1.5 block text-[13px] font-medium"
                  htmlFor="reminder-offset"
                >
                  Custom lead time
                </label>
                <div className="flex items-center gap-2">
                  <input
                    autoFocus
                    id="reminder-offset"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={MAX_ALERT_MINUTES / unit}
                    aria-label={
                      "Custom " +
                      (unit === 1
                        ? "minutes"
                        : unit === 60
                          ? "hours"
                          : "days") +
                      " before"
                    }
                    name="customOffset"
                    value={custom}
                    disabled={full}
                    onChange={(e) => setCustom(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (canAdd) addCustom();
                        else e.currentTarget.reportValidity();
                      }
                    }}
                    className={cn(input, "flex-1 px-2")}
                  />
                  <select
                    name="offsetUnit"
                    aria-label="Lead time unit"
                    className={cn(input, "w-auto max-w-[45%] px-2")}
                    value={unit}
                    onChange={(e) => setUnit(Number(e.target.value))}
                  >
                    <option value={1}>Minutes</option>
                    <option value={60}>Hours</option>
                    <option value={1440}>Days</option>
                  </select>
                  <button
                    type="button"
                    className="min-h-11 rounded-xl bg-zinc-50 px-4 font-medium text-zinc-950 disabled:opacity-50"
                    disabled={!canAdd}
                    onClick={addCustom}
                  >
                    Add
                  </button>
                </div>
                <p className="mt-1.5 text-xs text-zinc-400">
                  {custom && offsets.includes(customMinutes)
                    ? "Already selected."
                    : "Choose up to one week before."}
                </p>
              </div>
            )}
            {full && (
              <p className="mt-2 text-xs text-zinc-400">
                All ten times selected. Remove one to add another.
              </p>
            )}
            {snoozed ? (
              <p className="mt-2 text-xs leading-5 text-zinc-300">
                Snoozed until the new due time. Advance alerts resume next
                occurrence.
              </p>
            ) : (
              missed > 0 && (
                <p
                  role="status"
                  className="mt-2 text-xs leading-5 text-zinc-300"
                >
                  {missed === chosen.length && !value.repeat_alert_minutes
                    ? "All selected times have passed. Choose a later time to get an alert."
                    : "Past advance alerts will be skipped."}
                </p>
              )
            )}
          </div>
          <div className="mt-4">
            <label className="block font-medium">
              Keep reminding me until done
              <select
                className={cn(input, "mt-1.5 font-normal")}
                value={repeat}
                onChange={(e) => {
                  const next = e.target.value;
                  setRepeat(next);
                  onChange({
                    ...value,
                    repeat_alert_minutes: Number(next) || undefined,
                  });
                }}
              >
                <option value="">Off</option>
                {intervals.map((minutes) => (
                  <option key={minutes} value={minutes}>
                    Every {duration(minutes)}
                  </option>
                ))}
                <option value="custom">Custom interval</option>
              </select>
            </label>
            {repeat === "custom" && (
              <label className="mt-3 block font-medium">
                Minutes between alerts
                <input
                  className={cn(input, "mt-1.5")}
                  type="number"
                  inputMode="numeric"
                  required
                  min={1}
                  max={MAX_ALERT_MINUTES}
                  value={value.repeat_alert_minutes ?? ""}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      repeat_alert_minutes: e.target.valueAsNumber || undefined,
                    })
                  }
                />
              </label>
            )}
            {repeat && (
              <p className="mt-2 text-xs leading-5 text-zinc-400">
                Starts after the due time. Snooze to pause follow-ups.
              </p>
            )}
          </div>
          <div className="mt-4 border-t border-zinc-800 pt-3">
            <ModuleChannels
              source="reminder"
              showSummary
              ids={value.channel_ids ?? []}
              onChange={(ids) =>
                onChange({
                  ...value,
                  channel_ids: ids.length ? ids : undefined,
                })
              }
            />
          </div>
        </>
      )}
    </section>
  );
}
