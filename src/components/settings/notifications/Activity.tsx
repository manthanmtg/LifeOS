"use client";
import { useState } from "react";
import { History, Inbox, RefreshCw } from "lucide-react";
import type {
  NotificationOverview,
  NotificationPreview,
} from "@/lib/notifications/contracts";
import { isSourceId, sourceCatalog } from "@/lib/notifications/catalog";
import { cn } from "@/lib/utils";
import { card, heading, muted, linkBtn, timestamp } from "./controls";

const labels = {
  sent: "Sent",
  failed: "Retry pending",
  dead_letter: "Stopped",
  processing: "Sending",
  pending: "Queued",
  unrouted: "No channel",
  ready: "Ready",
};
export function Status({ value }: { value: keyof typeof labels }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 rounded-full px-2.5 py-1 text-xs font-medium",
        value === "sent"
          ? "bg-success/10 text-success"
          : value === "dead_letter"
            ? "bg-danger/10 text-danger"
            : value === "unrouted" || value === "failed"
              ? "bg-warning/10 text-warning"
              : "bg-zinc-800 text-zinc-200",
      )}
    >
      {labels[value]}
    </span>
  );
}
export function Preview({
  preview,
  enabled,
}: {
  preview: NotificationPreview;
  enabled: boolean;
}) {
  return (
    <div className="border-t border-zinc-800 p-5">
      <h3 className={heading}>Due reminders · {preview.total}</h3>
      <p className={cn(muted, "mt-1")}>
        {!enabled && "Delivery is paused. "}Preview uses your catch-up window
        and current module and channel rules. No messages sent.
      </p>
      {preview.failed_sources.length > 0 && (
        <p className="text-warning">
          Unavailable modules · {preview.failed_sources.join(", ")}
        </p>
      )}
      {preview.skipped > 0 && (
        <p className="text-warning">
          {preview.skipped} invalid records skipped
        </p>
      )}
      {preview.total > 100 && <p>Showing the first 100 results.</p>}
      <div className="mt-2 max-h-72 divide-y divide-zinc-800 overflow-auto">
        {preview.items.map((item, i) => (
          <div
            key={i}
            className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
          >
            <div className="[overflow-wrap:anywhere]">
              {item.title}
              <p className="text-xs text-zinc-400">
                {item.scheduled_date} ·{" "}
                {isSourceId(item.module_type) &&
                  sourceCatalog[item.module_type].label}{" "}
                · {item.channel || "No matching destination"}
              </p>
            </div>
            <Status value={item.status} />
          </div>
        ))}
      </div>
    </div>
  );
}
export function Activity({
  data,
  refresh,
}: {
  data: NotificationOverview;
  refresh: () => void;
}) {
  const [filter, setFilter] = useState("all");
  const rows = data.recent_deliveries.filter(
    (d) =>
      filter === "all" ||
      filter === d.status ||
      (filter === "issues" && ["failed", "dead_letter"].includes(d.status)),
  );
  const counts = data.delivery_counts;
  return (
    <section className={card}>
      <div className="flex flex-wrap items-center justify-between gap-2 p-5">
        <div>
          <h3 className={cn(heading, "flex items-center gap-2")}>
            <History size={18} />
            Delivery history
          </h3>
          <p className="mt-1 text-xs text-zinc-400">
            90 days · {counts.sent} sent · {counts.failed} retry pending ·{" "}
            {counts.dead_letter} stopped
          </p>
        </div>
        <div className="flex items-center gap-3">
          {data.recent_deliveries.length > 0 && (
            <select
              className="min-h-11 rounded-lg border border-zinc-700 bg-zinc-950 px-2 text-sm"
              value={filter}
              aria-label="Filter recent deliveries"
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="all">Latest 20</option>
              <option value="sent">Sent</option>
              <option value="issues">Issues</option>
              <option value="pending">Queued</option>
            </select>
          )}
          <button className={linkBtn} onClick={refresh}>
            <RefreshCw size={15} />
            Refresh
          </button>
        </div>
      </div>
      {!rows.length && (
        <div className="flex items-center gap-3 border-t border-zinc-800 p-5 text-sm text-zinc-400">
          <Inbox size={20} />
          {data.recent_deliveries.length
            ? "No matches in the latest 20 deliveries."
            : "No deliveries yet. Channel tests stay out of this history."}
        </div>
      )}
      {rows.map((row) => (
        <div
          key={row.id}
          className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 p-5 text-sm"
        >
          <div className="min-w-0 flex-1 basis-48 [overflow-wrap:anywhere]">
            <p className="font-medium">{row.message.title}</p>
            <p className="mt-1 text-xs text-zinc-400">
              {row.channel.name} · {timestamp(row.updated_at)} · Attempts{" "}
              {row.attempt_count}
            </p>
            {row.last_error && (
              <p className="mt-1 text-xs text-warning">
                {row.last_error.message}
                {row.next_attempt_at &&
                  ` · Retry after ${timestamp(row.next_attempt_at)}`}
              </p>
            )}
          </div>
          <Status value={row.status} />
        </div>
      ))}
    </section>
  );
}
