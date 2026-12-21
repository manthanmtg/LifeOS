"use client";

import { RefreshCw, Repeat } from "lucide-react";
import { cn } from "@/lib/utils";
import { currencySymbol } from "../lib/format";
import type { RecurringDueItem } from "../themes/registry";

interface RecurringDueStripProps {
  recurring: RecurringDueItem[];
  sweep: {
    running: boolean;
    error: string | null;
    result: { created: number; skipped: number } | null;
  };
  compact?: boolean;
}

function dueLabel(nextRenewal: string): string {
  const d = new Date(nextRenewal);
  if (Number.isNaN(d.getTime())) return "Unknown";
  const today = new Date(new Date().toISOString().slice(0, 10));
  const days = Math.round((d.getTime() - today.getTime()) / 86_400_000);
  if (days < 0) return `Overdue by ${Math.abs(days)}d`;
  if (days === 0) return "Due today";
  return `Due in ${days}d`;
}

/** Dashboard strip of active auto-post templates + sweep status. */
export default function RecurringDueStrip({
  recurring,
  sweep,
  compact = false,
}: RecurringDueStripProps) {
  const active = recurring.filter((t) => t.auto_post);

  return (
    <div className="bg-zinc-900/60 border border-zinc-800 rounded-2xl p-4">
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-sm font-medium text-zinc-50 flex items-center gap-2">
          <Repeat className="w-3 h-3 text-accent" aria-hidden="true" />{" "}
          Scheduled expenses
        </h4>
        {sweep.running && (
          <span className="flex items-center gap-1.5 text-xs font-semibold tracking-normal text-zinc-500">
            <RefreshCw className="w-3 h-3 animate-spin" aria-hidden="true" />{" "}
            Syncing
          </span>
        )}
      </div>

      {sweep.error && (
        <p
          role="alert"
          className="mb-3 px-3 py-2 rounded-xl bg-warning/10 border border-warning/20 text-warning text-xs font-bold"
        >
          Auto-post warning: {sweep.error}
        </p>
      )}

      {sweep.result &&
        (sweep.result.created > 0 || sweep.result.skipped > 0) && (
          <p className="mb-3 px-3 py-2 rounded-xl bg-success/10 border border-success/20 text-success text-xs font-bold">
            {sweep.result.created > 0 &&
              `Posted ${sweep.result.created} recurring entr${sweep.result.created === 1 ? "y" : "ies"}`}
            {sweep.result.created > 0 && sweep.result.skipped > 0 && " · "}
            {sweep.result.skipped > 0 &&
              `${sweep.result.skipped} skipped (older than catch-up window)`}
          </p>
        )}

      {active.length === 0 ? (
        <p className="text-sm text-zinc-400">
          No active schedules.{" "}
          <span className="hidden lg:inline">Add one in Schedules.</span>
        </p>
      ) : (
        <div
          className={cn(
            "space-y-1.5",
            compact && "max-h-[132px] overflow-y-auto custom-scrollbar",
          )}
        >
          {active.slice(0, compact ? 5 : active.length).map((t) => (
            <div
              key={t.id}
              className="flex items-center justify-between gap-2 px-3 py-2 bg-zinc-950/40 border border-zinc-800/50 rounded-xl"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-zinc-200 truncate">
                  {t.name}
                </p>
                <p className="text-xs text-zinc-400">
                  {t.billing_cycle} · {dueLabel(t.next_renewal_date)}
                </p>
              </div>
              <span className="shrink-0 text-sm font-medium tabular-nums text-zinc-300">
                {currencySymbol(t.currency)}
                {t.cost.toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      )}
      <p className="mt-2 text-xs text-zinc-400 lg:hidden">
        Open More for Schedules and Settings.
      </p>
    </div>
  );
}
