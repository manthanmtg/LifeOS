"use client";

import { useState } from "react";
import { Check, Send } from "lucide-react";
import { ModuleChannels } from "@/components/notifications/ModuleChannels";
import type { Reminder } from "@/lib/schemas";
import { cn } from "@/lib/utils";
import { duration, MAX_ALERT_MINUTES, MAX_ALERT_TIMES } from "./alerts";

const presets = [0, 5, 10, 15, 30, 60, 1440];
const intervals = [5, 10, 15, 30, 60, 120, 1440];
const input =
  "min-h-11 w-full min-w-0 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-base sm:text-sm text-zinc-100 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20";

export type AlertOptions = Pick<
  Reminder,
  "notify" | "alert_offsets_minutes" | "repeat_alert_minutes" | "channel_ids"
>;

export default function AlertFields({
  value,
  onChange,
  snoozed,
}: {
  value: AlertOptions;
  onChange: (value: AlertOptions) => void;
  snoozed: boolean;
}) {
  const [custom, setCustom] = useState("");
  const [repeat, setRepeat] = useState(() => {
    const minutes = value.repeat_alert_minutes;
    if (!minutes) return "";
    return intervals.includes(minutes) ? String(minutes) : "custom";
  });
  const offsets = value.alert_offsets_minutes ?? [0];
  const full = offsets.length >= MAX_ALERT_TIMES;
  const customMinutes = Number(custom);
  function toggle(minutes: number) {
    const next = offsets.includes(minutes)
      ? offsets.filter((offset) => offset !== minutes)
      : [...offsets, minutes].sort((a, b) => a - b);
    onChange({ ...value, alert_offsets_minutes: next });
  }

  return (
    <div className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-3 sm:p-4">
      <label className="flex min-h-11 cursor-pointer items-start gap-3">
        <Send aria-hidden size={17} className="mt-0.5 shrink-0 text-accent" />
        <span className="flex-1">
          Send a reminder alert
          <span className="mt-1 block text-xs font-normal leading-relaxed text-zinc-400">
            Share the title and due time with your notification channels. Notes
            stay private.
          </span>
        </span>
        <input
          aria-label="Send a reminder alert"
          type="checkbox"
          checked={value.notify}
          onChange={(event) =>
            onChange({ ...value, notify: event.target.checked })
          }
          className="size-5 accent-accent"
        />
      </label>
      {value.notify && (
        <>
          <fieldset>
            <legend className="mb-2">
              Alert times{" "}
              <span className="font-normal text-zinc-400">
                (choose one or more)
              </span>
            </legend>
            <div className="flex flex-wrap gap-1.5">
              {Array.from(new Set([...presets, ...offsets])).map((minutes) => {
                const selected = offsets.includes(minutes);
                return (
                  <button
                    key={minutes}
                    type="button"
                    aria-pressed={selected}
                    disabled={!selected && full}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-2.5 min-h-9 text-xs disabled:opacity-50",
                      selected
                        ? "border-accent/60 bg-accent/10 text-accent"
                        : "border-zinc-700 hover:border-zinc-500",
                    )}
                    onClick={() => toggle(minutes)}
                  >
                    {selected && <Check aria-hidden size={13} />}
                    {minutes === 0
                      ? "At due time"
                      : duration(minutes) + " before"}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex items-center gap-2">
              <input
                type="number"
                name="customOffset"
                aria-label="Custom minutes before"
                placeholder="Minutes before"
                min={1}
                max={MAX_ALERT_MINUTES}
                disabled={full}
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                className={input}
              />
              <button
                type="button"
                disabled={
                  full ||
                  !Number.isInteger(customMinutes) ||
                  customMinutes < 1 ||
                  customMinutes > MAX_ALERT_MINUTES ||
                  offsets.includes(customMinutes)
                }
                onClick={() => {
                  toggle(customMinutes);
                  setCustom("");
                }}
                className="min-h-11 rounded-xl bg-zinc-800 px-4 text-accent disabled:opacity-50"
              >
                Add
              </button>
            </div>
            <p className="mt-1 text-xs font-normal leading-relaxed text-zinc-400">
              Up to {MAX_ALERT_TIMES} alerts, up to a week ahead. Past advance
              alerts are skipped.
            </p>
            {snoozed && (
              <p className="mt-1 text-xs text-warning">
                Snoozed until the new due time. Advance alerts resume next
                occurrence.
              </p>
            )}
          </fieldset>
          <label className="block">
            Keep reminding me until done
            <select
              className={cn(input, "mt-1.5")}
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
            <label className="block">
              Minutes between alerts
              <input
                type="number"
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
                className={cn(input, "mt-1.5")}
              />
            </label>
          )}
          {repeat && (
            <p className="text-xs font-normal leading-relaxed text-zinc-400">
              Follow-ups start one interval after the due time. Complete the
              reminder to stop them or snooze to pause.
            </p>
          )}
          <ModuleChannels
            source="reminder"
            ids={value.channel_ids ?? []}
            onChange={(ids) =>
              onChange({ ...value, channel_ids: ids.length ? ids : undefined })
            }
          />
        </>
      )}
    </div>
  );
}
