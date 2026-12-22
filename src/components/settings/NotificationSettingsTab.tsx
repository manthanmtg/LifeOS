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
function hour(value: number) {
  return String(value).padStart(2, "0") + ":00";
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
  const valid = validateIanaTimezone(zone.trim());
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    if (
      valid &&
      (await mutate(
        "settings",
        "PUT",
        { timezone: zone.trim(), deliveryHour: Number(values.get("hour")) },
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
          />
        </label>
        <datalist id="notification-zones">
          {["UTC", ...(Intl.supportedValuesOf?.("timeZone") ?? [])].map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
        <label>
          Delivery hour
          <select
            className={field}
            name="hour"
            defaultValue={data.settings.deliveryHour}
          >
            {Array.from({ length: 24 }, (_, i) => (
              <option key={i} value={i}>
                {hour(i)}
              </option>
            ))}
          </select>
        </label>
        <button disabled={!valid} className={primary}>
          Save schedule
        </button>
        <button type="button" className={linkBtn} onClick={close}>
          Cancel
        </button>
      </div>
      {!valid && (
        <p className="mt-2 text-danger">
          Enter a time zone such as Asia/Kolkata.
        </p>
      )}
      <p className="mt-3 text-xs text-zinc-400">
        The server checks for due reminders when the dispatch script runs.
        Schedule it hourly. Missed reminders remain eligible for 36 hours.
      </p>
    </form>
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
          ? `${result.deliveries_sent} sent · ${result.deliveries_created} queued this run · ${result.deliveries_deduplicated} already recorded · ${result.deliveries_failed} retries · ${result.deliveries_dead_lettered} stopped · ${result.unrouted ?? 0} unrouted · ${result.items_skipped} invalid · ${result.sources_failed?.length ?? 0} source errors`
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
      <div className="animate-pulse space-y-5">
        <SkeletonBlock className="h-40 w-full rounded-2xl" />
        <div className="grid gap-5 lg:grid-cols-2">
          <SkeletonBlock className="h-96 rounded-2xl" />
          <SkeletonBlock className="h-72 rounded-2xl" />
        </div>
      </div>
    );
  const { settings, channels, encryption_ready } = data;
  const active = channels.filter((c) => c.enabled).length;
  const ready = encryption_ready && active > 0;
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
                  ? "Connect and enable a channel to deliver reminders."
                  : enabled
                    ? `${active} active ${active === 1 ? "channel" : "channels"} · Module and item rules apply.`
                    : "Global delivery is off. No reminders will be sent."}
              </p>
              {enabled && ready && (
                <p className="mt-1 text-xs text-zinc-400">
                  {data.last_dispatch_at
                    ? `Last dispatch check · ${timestamp(data.last_dispatch_at)}`
                    : "No dispatch recorded yet. Check the hourly scheduler or preview due reminders."}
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
        <div className="flex flex-wrap items-center justify-between gap-x-4 border-t border-zinc-800 px-5 py-2 sm:px-6">
          <button
            className={cn(linkBtn, "min-w-0 flex-wrap justify-start text-left")}
            onClick={() => setEditing(!editing)}
            aria-expanded={editing}
          >
            <Clock3 size={16} className="text-zinc-400" />
            Daily at {hour(settings.deliveryHour)} · {settings.timezone}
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
