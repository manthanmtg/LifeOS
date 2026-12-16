"use client";

import { useState } from "react";
import {
  CalendarHeart,
  CheckCircle2,
  ChevronRight,
  Pill,
  Syringe,
  Sparkle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { daysUntil, formatDate } from "./helpers";
import type { HealthAlert } from "./selectors";

function dueLabel(date: string) {
  const days = daysUntil(date);
  if (days === null) return formatDate(date);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days < 0) return `${-days} day${days === -1 ? "" : "s"} overdue`;
  return `In ${days} days`;
}

export default function AlertsBanner({
  alerts,
  onOpen,
}: {
  alerts: HealthAlert[];
  onOpen: (alert: HealthAlert) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <section
      aria-label="Upcoming care"
      className="flex flex-col gap-4 rounded-2xl border border-accent/10 bg-linear-to-r from-accent/15 to-accent/5 p-4 md:flex-row md:items-center md:gap-6 md:p-6"
    >
      <div className="flex shrink-0 items-center gap-5 md:pr-5 md:border-r md:border-accent/25 lg:gap-6 lg:pr-8">
        <div aria-hidden="true" className="relative text-accent">
          <CalendarHeart
            strokeWidth={1.25}
            className="size-10 -rotate-6 lg:size-20"
          />
          <CheckCircle2 className="absolute -right-2 -bottom-1 size-4 rounded-full bg-background lg:size-7" />
          <Sparkle className="absolute -right-3 -top-1 size-3 lg:size-4" />
        </div>
        <div>
          <h2 className="text-lg font-bold tracking-tight text-zinc-50 lg:text-2xl">
            Upcoming care
          </h2>
          <p className="text-sm text-zinc-400">
            {alerts.some((a) => a.status === "overdue")
              ? "Overdue & next 30 days"
              : "Next 30 days"}
          </p>
        </div>
      </div>
      {alerts.length === 0 ? (
        <p className="text-sm text-zinc-300">
          No vaccinations or medication refills due.
        </p>
      ) : (
        <div className="min-w-0 flex-1 divide-y divide-accent/15 rounded-xl bg-background/55 px-3 sm:px-5">
          {(expanded ? alerts : alerts.slice(0, 3)).map((alert) => {
            const Icon = alert.kind === "medications" ? Pill : Syringe;
            return (
              <button
                key={`${alert.profileId}-${alert.kind}-${alert.record.id}`}
                onClick={() => onOpen(alert)}
                className="flex w-full items-center gap-2 py-3 text-left text-sm text-zinc-100 hover:text-accent focus-visible:outline-accent sm:gap-3 sm:text-base"
              >
                <Icon className="size-5 shrink-0 text-accent" />
                <span className="min-w-0 flex-1 wrap-anywhere">
                  <strong className="font-semibold">{alert.profileName}</strong>{" "}
                  · {alert.record.name}{" "}
                  {alert.kind === "medications" ? "refill" : "vaccination"}
                </span>
                <time
                  dateTime={alert.date}
                  title={formatDate(alert.date)}
                  className={cn(
                    "rounded-full px-2.5 py-1 text-center text-xs font-medium sm:text-sm",
                    alert.status === "overdue"
                      ? "bg-danger/15 text-zinc-100"
                      : "bg-accent/15 text-zinc-100",
                  )}
                >
                  {dueLabel(alert.date)}
                </time>
                <ChevronRight className="size-4 shrink-0 text-zinc-400" />
              </button>
            );
          })}
          {alerts.length > 3 && (
            <button
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
              className="min-h-11 w-full text-sm font-semibold text-zinc-200 hover:underline"
            >
              {expanded ? "Show fewer" : `Show all ${alerts.length} reminders`}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
