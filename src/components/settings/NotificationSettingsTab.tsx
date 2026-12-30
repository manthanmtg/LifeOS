"use client";
import { useState, useEffect, type FormEvent } from "react";
import {
  BellRing,
  BellOff,
  Clock3,
  Eye,
  Play,
  Pause,
  RefreshCw,
} from "lucide-react";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import { cn } from "@/lib/utils";
import type {
  NotificationOverview,
  NotificationPreview,
  NotificationDispatchSummary,
} from "@/lib/notifications/contracts";
import { validateIanaTimezone } from "@/lib/notifications/time";
import { Channels } from "./notifications/Channels";
import { Routes } from "./notifications/Routes";
import { Preview, Activity } from "./notifications/Activity";
import {
  primary,
  btn,
  field,
  linkBtn,
  muted,
  timestamp,
  card,
  Toggle,
  type Mutate,
} from "./notifications/controls";

async function request<T>(
  path: string,
  method = "GET",
  payload?: unknown,
): Promise<T> {
  const response = await fetch("/api/notifications/" + path, {
    method,
    cache: "no-store",
    ...(payload
      ? {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      : {}),
  });
  const json = await response.json();
  if (!response.ok) throw new Error(json.error || "Could not complete request");
  return json.data;
}
function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Could not reach the server.";
}
function hour(value: number, minute = 0) {
  return String(value).padStart(2, "0") + ":" + String(minute).padStart(2, "0");
}
function Schedule({
  data,
  mutate,
  close,
}: {
  data: NotificationOverview;
  mutate: Mutate;
  close: () => void;
}) {
  const [zone, setZone] = useState(data.settings.timezone);
  const [quiet, setQuiet] = useState(!!data.settings.quietHours);
  const [start, setStart] = useState(
    data.settings.quietHours?.start ?? "22:00",
  );
  const [end, setEnd] = useState(data.settings.quietHours?.end ?? "07:00");
  const [origin, setOrigin] = useState(data.settings.appOrigin ?? "");
  const valid = validateIanaTimezone(zone.trim());
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const [deliveryHour, deliveryMinute] = String(values.get("time"))
      .split(":")
      .map(Number);
    if (
      valid &&
      (await mutate(
        "settings",
        "PUT",
        {
          timezone: zone.trim(),
          deliveryHour,
          deliveryMinute,
          catchUpHours: Number(values.get("catchUpHours")),
          quietHours: quiet ? { start, end } : null,
          appOrigin: origin.trim() || null,
        },
        "Schedule saved.",
      ))
    )
      close();
  }
  return (
    <form
      onSubmit={save}
      className="border-t border-zinc-800 p-5 text-sm text-zinc-300"
    >
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-0 flex-1 basis-44">
          Time zone
          <input
            className={field}
            list="notification-zones"
            value={zone}
            onChange={(e) => setZone(e.target.value)}
            required
            aria-invalid={!valid}
            aria-describedby={!valid ? "notification-zone-error" : undefined}
          />
        </label>
        <datalist id="notification-zones">
          {["UTC", ...(Intl.supportedValuesOf?.("timeZone") ?? [])].map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
        <label>
          Daily time
          <input
            className={field}
            name="time"
            type="time"
            required
            defaultValue={hour(
              data.settings.deliveryHour,
              data.settings.deliveryMinute,
            )}
          />
        </label>
        <label className="w-36">
          Catch-up (hours)
          <input
            className={field}
            name="catchUpHours"
            type="number"
            required
            min={1}
            max={168}
            defaultValue={data.settings.catchUpHours}
            aria-describedby="catch-up-help"
          />
        </label>
      </div>
      <p className="mt-2 text-xs text-zinc-400" id="catch-up-help">
        After downtime or quiet hours, send only the latest applicable alert
        within this window (1–168 hours).
      </p>
      <div className="my-4 flex flex-wrap items-end gap-4">
        <label className="flex min-h-11 items-center gap-2">
          <input
            className="size-4 accent-accent"
            type="checkbox"
            checked={quiet}
            onChange={(e) => setQuiet(e.target.checked)}
          />
          Quiet hours
        </label>
        {quiet && (
          <>
            <label>
              From
              <input
                className={field}
                type="time"
                required
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
            </label>
            <label>
              Until
              <input
                className={field}
                type="time"
                required
                value={end}
                onChange={(e) => setEnd(e.target.value)}
              />
            </label>
            <p className="basis-full text-xs text-zinc-400">
              {start === end
                ? "Choose different start and end times."
                : "Only urgent events bypass this window. Other alerts wait until quiet hours end, if still relevant."}
            </p>
          </>
        )}
      </div>
      <label>
        LifeOS address for message links
        <input
          type="url"
          className={field}
          value={origin}
          onChange={(e) => setOrigin(e.target.value)}
          placeholder="https://lifeos.example.com"
        />
      </label>
      <button
        type="button"
        className={linkBtn}
        onClick={() => setOrigin(window.location.origin)}
      >
        Use this site’s address
      </button>
      <div className="flex flex-wrap items-center gap-3">
        <button
          disabled={!valid || (quiet && start === end)}
          className={primary}
        >
          Save schedule
        </button>
        <button type="button" className={linkBtn} onClick={close}>
          Cancel
        </button>
      </div>
      {!valid && (
        <p id="notification-zone-error" className="mt-2 text-danger">
          Enter a time zone such as Asia/Kolkata.
        </p>
      )}
      <p className="mt-3 text-xs text-zinc-400">
        The server checks timed reminders every 15 seconds and scans all sources
        every minute.
      </p>
    </form>
  );
}
function WorkerStatus({ data }: { data: NotificationOverview }) {
  const [status, setStatus] = useState<{
    at?: string;
    issues?: number;
    now: number;
  }>(() => ({
    at: data.last_worker_at,
    issues: data.worker_errors,
    now: Date.now(),
  }));
  useEffect(() => {
    let active = true;
    const timer = setInterval(async () => {
      if (document.hidden) return;
      try {
        const health = await request<{ at?: string; issues: number }>(
          "dispatch",
        );
        if (active) setStatus({ ...health, now: Date.now() });
      } catch {
        if (active) setStatus((prev) => ({ ...prev, now: Date.now() }));
      }
    }, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);
  const stale = !status.at || status.now - Date.parse(status.at) > 120000;
  return (
    <p className={stale || status.issues ? "text-warning" : "text-success"}>
      {stale
        ? "No recent background check. Refresh to check the server worker or verify your external schedule."
        : "Background checks active · " + timestamp(status.at)}
      {!!status.issues && " · " + status.issues + " delivery or source issues"}
    </p>
  );
}
export function NotificationSettingsTab() {
  const [data, setData] = useState<NotificationOverview>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [preview, setPreview] = useState<NotificationPreview>();
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    let active = true;
    request<NotificationOverview>("overview")
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err) => {
        if (active) setError(errorText(err));
      });
    return () => {
      active = false;
    };
  }, []);
  async function refresh() {
    setBusy(true);
    setNotice("");
    setError("");
    setPreview(undefined);
    try {
      setData(await request("overview"));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  const mutate: Mutate = async (path, method, body, message) => {
    setBusy(true);
    setNotice("");
    setError("");
    let ok = false;
    try {
      const result = await request<NotificationDispatchSummary>(
        path,
        method,
        body,
      );
      ok = true;
      setNotice(
        path === "dispatch"
          ? `${result.deliveries_sent} sent · ${result.inbox_created ?? 0} added to inbox · ${result.deliveries_created} queued this run · ${result.deliveries_deduplicated} already recorded · ${result.deliveries_failed} retries · ${result.deliveries_dead_lettered} stopped · ${result.unrouted ?? 0} unrouted · ${result.items_skipped} invalid · ${result.sources_failed?.length ?? 0} source errors`
          : message,
      );
    } catch (err) {
      setError(errorText(err));
    }
    if (ok || path.endsWith("/test")) {
      setPreview(undefined);
      try {
        setData(await request("overview"));
      } catch {
        setError("Could not refresh settings. Refresh to see current status.");
      }
    }
    setBusy(false);
    return ok;
  };
  async function showPreview() {
    if (preview) {
      setPreview(undefined);
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      setPreview(await request("preview"));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  if (!data)
    return error ? (
      <div role="alert" className="space-y-3">
        <p>{error}</p>
        <button className={btn} onClick={refresh}>
          <RefreshCw size={16} />
          Try again
        </button>
      </div>
    ) : (
      <div
        role="status"
        aria-label="Loading notification settings"
        className="motion-safe:animate-pulse space-y-5"
      >
        <SkeletonBlock className="h-40 w-full rounded-2xl" />
        <div className="grid gap-5 lg:grid-cols-2">
          <SkeletonBlock className="h-96 rounded-2xl" />
          <SkeletonBlock className="h-72 rounded-2xl" />
        </div>
      </div>
    );
  const { settings, channels, encryption_ready } = data;
  const active = channels.filter((c) => c.enabled).length;
  const ready = (encryption_ready && active > 0) || !!settings.inbox;
  const enabled = settings.enabled;
  const Icon = enabled && ready ? BellRing : BellOff;
  return (
    <fieldset
      disabled={busy}
      aria-busy={busy}
      className="min-w-0 space-y-5 text-zinc-100 [&_button:enabled]:cursor-pointer [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-offset-2 [&_button:focus-visible]:outline-accent"
    >
      <legend className="sr-only">Notification settings</legend>
      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
          <div className="flex min-w-0 flex-1 basis-72 items-start gap-4">
            <span
              className={cn(
                "rounded-2xl p-3",
                enabled && ready
                  ? "bg-success/10 text-success"
                  : "bg-accent/10 text-accent",
              )}
            >
              <Icon size={24} />
            </span>
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-zinc-50">
                {enabled
                  ? ready
                    ? "Delivery enabled"
                    : "Delivery needs attention"
                  : "Delivery paused"}
              </h2>
              <p className={cn(muted, "mt-1")}>
                {!ready
                  ? "Turn on the inbox or connect an external channel."
                  : enabled
                    ? `${settings.inbox ? "Private inbox · " : ""}${active} active ${active === 1 ? "channel" : "channels"} · Module and item rules apply.`
                    : "Global delivery is off. No reminders will be sent."}
              </p>
              {enabled && ready && (
                <p className="mt-1 text-xs text-zinc-400">
                  {data.last_dispatch_at
                    ? `Last dispatch check · ${timestamp(data.last_dispatch_at)}`
                    : "No dispatch recorded yet. Preview due reminders below."}
                </p>
              )}
            </div>
          </div>
          <button
            disabled={!enabled && !ready}
            className={enabled ? btn : primary}
            onClick={() =>
              mutate(
                "settings",
                "PUT",
                { enabled: !enabled },
                enabled
                  ? "Delivery paused."
                  : "Delivery enabled for due reminders.",
              )
            }
          >
            {enabled ? <Pause size={16} /> : <BellRing size={16} />}
            {enabled ? "Pause delivery" : "Enable delivery"}
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 px-5 py-3 sm:px-6">
          <div className="min-w-0 flex-1 basis-52">
            <h3 className="text-sm font-semibold">Private inbox</h3>
            <p className="mt-1 text-xs text-zinc-400">
              Keep alerts in LifeOS for 90 days. Works without an external
              channel.
            </p>
          </div>
          <Toggle
            label="Private inbox"
            on={!!settings.inbox}
            change={() =>
              mutate(
                "settings",
                "PUT",
                { inbox: !settings.inbox },
                settings.inbox ? "Inbox delivery paused." : "Inbox enabled.",
              )
            }
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 border-t border-zinc-800 px-5 py-2 sm:px-6">
          <button
            className={cn(linkBtn, "min-w-0 flex-wrap justify-start text-left")}
            onClick={() => setEditing(!editing)}
            aria-expanded={editing}
          >
            <Clock3 size={16} className="text-zinc-400" />
            Daily at {hour(
              settings.deliveryHour,
              settings.deliveryMinute,
            )} · {settings.timezone}
            {settings.quietHours && (
              <span className="text-xs text-zinc-400">
                Quiet {settings.quietHours.start}–{settings.quietHours.end}
              </span>
            )}
            <span className="ml-1 text-accent">
              {editing ? "Close" : "Edit schedule"}
            </span>
          </button>
          <div className="flex flex-wrap items-center gap-x-5">
            <button
              className={linkBtn}
              onClick={showPreview}
              aria-expanded={!!preview}
            >
              <Eye size={16} />
              {preview ? "Hide preview" : "Preview due"}
            </button>
            {preview && enabled && ready && (
              <button
                className={linkBtn}
                disabled={
                  preview.total <= 100 &&
                  !preview.items.some((item) => item.status === "ready")
                }
                onClick={() => mutate("dispatch", "POST", undefined, "")}
              >
                <Play size={15} />
                Send due now (up to 10)
              </button>
            )}
          </div>
        </div>
        <div className="space-y-1 px-5 pb-4 text-xs leading-relaxed text-zinc-400 sm:px-6">
          <p>
            Timed reminders follow their own alerts. Changes such as budget
            warnings are checked throughout the day.
          </p>
          {enabled && <WorkerStatus key={data.last_worker_at} data={data} />}
          {!data.link_origin && active > 0 && (
            <p>
              Set your LifeOS address in Edit schedule to include links in
              messages.
            </p>
          )}
        </div>
        {editing && (
          <Schedule
            data={data}
            mutate={mutate}
            close={() => setEditing(false)}
          />
        )}
        {preview && <Preview preview={preview} enabled={enabled} />}
      </section>
      {(busy || error || notice) && (
        <div
          className={cn(
            "sticky top-14 lg:top-2 z-10 rounded-xl border bg-zinc-900 px-4 py-3 text-sm shadow-sm",
            error
              ? "border-danger/30 text-danger"
              : "border-zinc-700 text-zinc-200",
          )}
          role={error ? "alert" : "status"}
        >
          {busy ? "Updating notifications…" : error || notice}
        </div>
      )}
      <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(300px,1fr)]">
        <Routes data={data} mutate={mutate} />
        <Channels data={data} mutate={mutate} />
      </div>
      <Activity data={data} refresh={refresh} />
    </fieldset>
  );
}
