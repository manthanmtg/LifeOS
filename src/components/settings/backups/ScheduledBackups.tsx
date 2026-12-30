"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock, History, RefreshCw, Send } from "lucide-react";
import type { Overview, Schedule } from "@/lib/backups/schedule";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import { cn } from "@/lib/utils";

const field =
  "mt-1 block w-full min-w-0 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-accent";
const button =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50";
const weekdays = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const zones = Array.from(
  new Set(["UTC", ...Intl.supportedValuesOf("timeZone")]),
);

const unconfirmed =
  "Delivery unconfirmed. Check Telegram and refresh backup history before sending again.";

async function request(method = "GET", body?: unknown): Promise<Overview> {
  const response = await fetch("/api/backups", {
    method,
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => null);
  if (!result) {
    if (method === "POST") throw new Error(unconfirmed);
    throw new Error("Backup service unavailable. Please reload.");
  }
  if (!response.ok || !result.success)
    throw new Error(result.error || "Could not load backups.");
  return result.data;
}

export function ScheduledBackups() {
  const [data, setData] = useState<Overview>();
  const [edit, setEdit] = useState<Schedule>();
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [history, setHistory] = useState(false);
  useEffect(() => {
    let active = true;
    request()
      .then((result) => {
        if (active) setData(result);
      })
      .catch(() => {
        if (active) setError("Could not load scheduled backups.");
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!data?.busy || pending) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const result = await request();
        if (active) {
          setData(result);
          setError("");
        }
      } catch {
        if (active)
          setError(
            "Could not refresh delivery status. Check Telegram and reload backup history.",
          );
      }
    }, 3000);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [data, pending]);

  const form = edit ?? data?.schedule;
  const selected = data?.channels.find((c) => c.id === form?.destination);
  async function submit(method: string) {
    if (
      method === "POST" &&
      !confirm(
        "Send an unencrypted backup with personal records and attachments to " +
          selected?.label +
          " now?",
      )
    )
      return;
    setPending(method);
    setError("");
    setNotice("");
    try {
      const result = await request(
        method,
        method === "GET"
          ? undefined
          : method === "POST"
            ? { action: "manual", revision: data?.revision }
            : { schedule: form, revision: data?.revision },
      );
      setData(result);
      setEdit(undefined);
      if (method === "PUT")
        setNotice(
          form?.enabled ? "Schedule saved." : "Scheduled backups disabled.",
        );
    } catch (e) {
      setError(
        method === "POST" && e instanceof TypeError
          ? unconfirmed
          : e instanceof Error
            ? e.message
            : "Request failed. Refresh to check backup history.",
      );
    } finally {
      setPending("");
    }
  }
  const change = (patch: Partial<Schedule>) => {
    if (form) setEdit({ ...form, ...patch });
    setNotice("");
    setError("");
  };
  const saved = data?.schedule;
  const date = (value?: string) =>
    value
      ? new Date(value).toLocaleString(undefined, {
          dateStyle: "medium",
          timeStyle: "short",
          timeZone: saved?.timezone,
        })
      : "—";
  const latest = data?.history[0];
  const disabled = !!pending || data?.busy;
  const paused = !data?.globalEnabled || !selected;
  return (
    <section
      aria-labelledby="scheduled-title"
      className="space-y-4 rounded-2xl border border-zinc-400/20 bg-zinc-900/60 p-5 sm:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3
            id="scheduled-title"
            className="flex items-center gap-2 text-base font-semibold text-zinc-200"
          >
            <CalendarClock className="size-5 shrink-0 text-accent" />
            Scheduled Backups
          </h3>
          <p className="mt-1 text-sm text-zinc-400">
            Send a compressed JSON backup to a connected Telegram chat.
          </p>
        </div>
        {form && (
          <button
            type="button"
            role="switch"
            aria-label="Enable scheduled backups"
            aria-checked={form.enabled}
            disabled={disabled}
            onClick={() => change({ enabled: !form.enabled })}
            className={cn(
              "mt-1 flex h-6 w-11 shrink-0 items-center rounded-full p-1",
              form.enabled ? "bg-accent" : "bg-zinc-700",
            )}
          >
            <span
              className={cn(
                "size-4 rounded-full bg-zinc-50 transition-transform",
                form.enabled && "translate-x-5",
              )}
            />
          </button>
        )}
      </div>
      {!data && !error && (
        <div
          role="status"
          aria-busy="true"
          aria-label="Loading scheduled backups"
          className="space-y-3 motion-safe:animate-pulse"
        >
          <SkeletonBlock className="h-10 w-full rounded-xl" />
          <div className="grid gap-3 sm:grid-cols-2">
            <SkeletonBlock className="h-10 w-full rounded-xl" />
            <SkeletonBlock className="h-10 w-full rounded-xl" />
          </div>
          <SkeletonBlock className="h-9 w-36 rounded-xl" />
        </div>
      )}
      {data && form && (
        <>
          {form.enabled && (
            <fieldset
              disabled={disabled}
              className="min-w-0 space-y-4 text-sm text-zinc-300"
            >
              <p className="rounded-xl border border-warning/30 bg-warning/10 p-3 text-zinc-200">
                Unencrypted file. Anyone in this chat can read your personal
                records and attachments. Stored credentials and sharing tokens
                are excluded.
              </p>
              <label className="block">
                Telegram destination
                <select
                  className={field}
                  value={selected?.id ?? ""}
                  onChange={(e) => change({ destination: e.target.value })}
                >
                  <option value="">Select a chat</option>
                  {data.channels.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              {paused && (
                <p className="text-warning">
                  {!data.globalEnabled
                    ? "Global delivery is paused. "
                    : form.destination
                      ? "Destination unavailable or changed. Select and save a tested channel. "
                      : "Choose an enabled, tested Telegram channel. "}
                  <Link
                    className="underline"
                    href="/admin/settings?tab=notifications"
                  >
                    Manage notifications
                  </Link>
                </p>
              )}
              {!data.workerEnabled && (
                <p className="text-warning">
                  Built-in worker is off. Automatic delivery requires the host
                  scheduler.
                </p>
              )}
              <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                <label className="min-w-0">
                  Frequency
                  <select
                    className={field}
                    value={form.frequency}
                    onChange={(e) =>
                      change({
                        frequency: e.target.value as Schedule["frequency"],
                      })
                    }
                  >
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                  </select>
                </label>
                {form.frequency === "weekly" && (
                  <label>
                    Day of week
                    <select
                      className={field}
                      value={form.weekday}
                      onChange={(e) =>
                        change({ weekday: Number(e.target.value) })
                      }
                    >
                      {weekdays.map((name, i) => (
                        <option key={name} value={i}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {form.frequency === "monthly" && (
                  <label>
                    Day of month
                    <select
                      className={field}
                      value={form.day}
                      onChange={(e) => change({ day: Number(e.target.value) })}
                    >
                      {Array.from({ length: 31 }, (_, i) => (
                        <option key={i} value={i + 1}>
                          {i + 1}
                        </option>
                      ))}
                    </select>
                    {form.day > 28 && (
                      <span className="text-xs">
                        Uses the last day of shorter months.
                      </span>
                    )}
                  </label>
                )}
                <label className="min-w-0">
                  Send at
                  <input
                    type="time"
                    className={field}
                    value={form.time}
                    onChange={(e) => change({ time: e.target.value })}
                  />
                </label>
                <label className="min-w-0">
                  Timezone
                  <select
                    className={field}
                    value={form.timezone}
                    onChange={(e) => change({ timezone: e.target.value })}
                  >
                    {[...new Set([form.timezone, ...zones])].map((zone) => (
                      <option key={zone}>{zone}</option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="flex gap-2">
                <input
                  type="checkbox"
                  className="accent-accent"
                  checked={form.silent}
                  onChange={(e) => change({ silent: e.target.checked })}
                />
                Send silently
              </label>
            </fieldset>
          )}
          {edit && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={
                  disabled || (form.enabled && (!selected || !form.time))
                }
                className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-zinc-50 hover:bg-accent-hover disabled:opacity-50"
                onClick={() => submit("PUT")}
              >
                {pending === "PUT"
                  ? "Saving…"
                  : form.enabled
                    ? "Save schedule"
                    : "Disable schedule"}
              </button>
              <button
                className={button}
                type="button"
                disabled={disabled}
                onClick={() => {
                  setEdit(undefined);
                  setError("");
                }}
              >
                Cancel
              </button>
            </div>
          )}
          {saved?.enabled && !edit && (
            <div className="grid gap-3 border-t border-zinc-700/60 pt-4 text-sm sm:grid-cols-2">
              <div>
                <p className="text-zinc-400">Last successful backup</p>
                {data.lastSent
                  ? date(data.lastSent.at)
                  : "None in the last 90 days"}
              </div>
              <div>
                <p className="text-zinc-400">Next run · {saved.timezone}</p>
                {paused ? "Paused" : date(data.nextAt)}
              </div>
            </div>
          )}
          {data.busy ? (
            <p role="status" className="text-sm text-zinc-300">
              Sending the backup in the background. You can leave this page and
              check history later.
            </p>
          ) : data.interrupted ? (
            <p role="status" className="text-sm text-warning">
              Backup interrupted. Check Telegram and history before sending
              again.
            </p>
          ) : (
            latest && (
              <p
                role="status"
                className={cn(
                  "text-sm",
                  latest.status === "sent" ? "text-success" : "text-warning",
                )}
              >
                {date(latest.at)} · {latest.message}{" "}
                {latest.status === "retrying" && "Retry scheduled."}{" "}
                {latest.bytes &&
                  latest.status === "sent" &&
                  formatSize(latest.bytes)}
              </p>
            )
          )}
          {(saved?.enabled || latest) && (
            <div className="flex flex-wrap items-center gap-2">
              {saved?.enabled && (
                <button
                  className={button}
                  type="button"
                  disabled={disabled || !!edit || paused}
                  onClick={() => submit("POST")}
                >
                  <Send className="size-4" />
                  {pending === "POST" || data.busy
                    ? "Sending…"
                    : "Send Backup Now"}
                </button>
              )}
              <button
                className={button}
                type="button"
                aria-expanded={history}
                onClick={() => setHistory(!history)}
              >
                <History className="size-4" />
                {history ? "Hide history" : "View history"}
              </button>
              {!edit && (
                <button
                  className={button}
                  type="button"
                  aria-label="Refresh backup history"
                  disabled={!!pending}
                  onClick={() => submit("GET")}
                >
                  <RefreshCw className="size-4" />
                </button>
              )}
            </div>
          )}
          {history && (
            <div className="divide-y divide-zinc-700/50 text-sm">
              <p className="pb-2 text-zinc-400">
                Latest 20 attempts in the past 90 days · {saved?.timezone}
              </p>
              {!latest && <p className="pt-2">No backups yet.</p>}
              {data.history.map((run, i) => (
                <div key={i} className="space-y-1 py-3 wrap-anywhere">
                  <p>
                    {date(run.at)} · {run.trigger} · {run.channel}
                  </p>
                  <p className="text-zinc-400">
                    {run.status} · {run.message}{" "}
                    {run.bytes && formatSize(run.bytes)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}{" "}
          <button
            type="button"
            disabled={!!pending}
            className="underline"
            onClick={() => submit("GET")}
          >
            Reload
          </button>
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm text-success">
          {notice}
        </p>
      )}
    </section>
  );
}
function formatSize(bytes: number) {
  return bytes >= 1e6
    ? (bytes / 1e6).toFixed(2) + " MB"
    : Math.ceil(bytes / 1000) + " KB";
}
