"use client";
import { useState } from "react";
import { Zap } from "lucide-react";
import {
  eventEnabled,
  eventName,
  leadDays,
  quickEvents,
  routineDays,
  sourceCatalog,
  type SourceId,
} from "@/lib/notifications/catalog";
import type {
  NotificationOverview,
  SourceRoute,
  EventRoute,
} from "@/lib/notifications/contracts";
import { field } from "./controls";
import { cn } from "@/lib/utils";

const labels: Record<string, string> = {
  due: "Reminder alerts",
  service_odometer: "Service mileage reached",
  installment_due: "EMI due",
  loan_completion: "Final EMI",
  contact_reminder: "Time to reconnect",
  refill: "Medication refills",
  appointment: "Upcoming visits",
  review: "In review",
  usage_limit: "Usage threshold",
  workout: "Workout check-in",
};
const check =
  "flex min-h-11 items-center gap-2 text-sm [&_input]:size-4 [&_input]:shrink-0 [&_input]:accent-accent";
const dayNames = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
function toggle<T>(values: T[], key: T) {
  return values.includes(key)
    ? values.filter((v) => v !== key)
    : [...values, key];
}
export function Timing({
  id,
  data,
  route,
  change,
  invalid,
}: {
  id: SourceId;
  data: NotificationOverview;
  route: SourceRoute;
  change: (next: SourceRoute) => void;
  invalid: (bad: boolean) => void;
}) {
  const days = leadDays[id];
  const [lead, setLead] = useState(
    (route.offsets_days ?? days ?? []).join(", "),
  );
  const weekdays = route.weekdays ?? routineDays[id];
  const quick = quickEvents[id] ?? [];
  const families = sourceCatalog[id].events.map(eventName);
  const destinations = data.channels.filter(
    (c) => !route.channel_ids || route.channel_ids.includes(c.id),
  );
  function setEvent(key: string, fields: Partial<EventRoute>) {
    const rule = {
      enabled: eventEnabled(id, route, key),
      ...route.events?.[key],
      ...fields,
    };
    change({ ...route, events: { ...route.events, [key]: rule } });
  }
  const hasSchedule = families.some((f) => !quick.includes(f));
  return (
    <div className="mt-3 space-y-4 border-t border-zinc-800 pt-3">
      {hasSchedule && (
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <label className="min-w-0 text-xs">
            Time for calendar alerts
            <input
              type="time"
              className={field}
              value={route.deliveryTime ?? ""}
              onChange={(e) =>
                change({ ...route, deliveryTime: e.target.value || undefined })
              }
            />
            <span className="mt-1 block text-zinc-400">
              Leave blank for the daily time.
            </span>
          </label>
          {days && (
            <label className="min-w-0 text-xs">
              {id === "health_profile"
                ? "Refill and visit lead days"
                : "Days before due"}
              <input
                className={field}
                value={lead}
                onChange={(e) => {
                  const text = e.target.value;
                  setLead(text);
                  const numbers = text.split(",").map((n) => n.trim());
                  const bad =
                    numbers.length > 10 ||
                    new Set(numbers.map(Number)).size !== numbers.length ||
                    numbers.some((n) => !/^\d+$/.test(n) || Number(n) > 365);
                  invalid(bad);
                  if (!bad)
                    change({ ...route, offsets_days: numbers.map(Number) });
                }}
              />
              <span className="mt-1 block text-zinc-400">
                Use 0 for the due date.
              </span>
            </label>
          )}
        </div>
      )}
      {weekdays && (
        <fieldset>
          <legend className="text-xs">
            {id === "fitness_workout"
              ? "Workout days · Progress arrives on Mondays"
              : "Reminder days"}
          </legend>
          <div className="mt-1 flex flex-wrap gap-1">
            {dayNames.map((label, n) => (
              <button
                key={n}
                type="button"
                aria-label={label}
                aria-pressed={weekdays.includes(n)}
                className={cn(
                  "min-h-11 min-w-11 rounded-lg border text-xs",
                  weekdays.includes(n)
                    ? "border-accent/50 bg-accent/10 text-accent"
                    : "border-zinc-700",
                )}
                disabled={weekdays.length === 1 && weekdays.includes(n)}
                onClick={() =>
                  change({ ...route, weekdays: toggle(weekdays, n) })
                }
              >
                {label.slice(0, 3)}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      {(id === "expense" || id === "ai_usage") && (
        <label className="block text-xs">
          Usage warning at {route.threshold ?? 80}%
          <input
            type="range"
            min={1}
            max={100}
            className="block h-11 w-full accent-accent"
            value={route.threshold ?? 80}
            onChange={(e) =>
              change({ ...route, threshold: Number(e.target.value) })
            }
          />
        </label>
      )}
      {hasSchedule && (
        <label className={check}>
          <input
            type="checkbox"
            checked={!!route.digest}
            onChange={(e) => change({ ...route, digest: e.target.checked })}
          />
          Group routine alerts into a digest by channel
        </label>
      )}
      <div>
        <h5 className="font-medium text-zinc-100">Events and priority</h5>
        <p className="my-1 text-xs leading-relaxed text-zinc-400">
          Urgent alerts bypass quiet hours. Event destinations can only narrow
          the module selection.
        </p>
        {families.map((key) => {
          const rule = route.events?.[key];
          const enabled = eventEnabled(id, route, key);
          const title =
            labels[key] ??
            key.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
          const ids = rule?.channel_ids;
          return (
            <div className="border-b border-zinc-800 py-1.5" key={key}>
              <div className="flex flex-wrap items-center justify-between gap-x-3">
                <label className={check}>
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={(e) =>
                      setEvent(key, { enabled: e.target.checked })
                    }
                  />
                  {title}
                </label>
                {quick.includes(key) && (
                  <span className="inline-flex items-center gap-1 text-xs text-accent">
                    <Zap size={13} />
                    {id === "reminder" ? "At chosen times" : "On change"}
                  </span>
                )}
              </div>
              {enabled && (
                <div className="flex flex-wrap items-center gap-x-4 pl-6">
                  <label className={cn(check, "text-xs")}>
                    <input
                      type="checkbox"
                      aria-label={title + " urgent"}
                      checked={!!rule?.urgent}
                      onChange={(e) =>
                        setEvent(key, { urgent: e.target.checked })
                      }
                    />
                    Urgent
                  </label>
                  {(destinations.length > 0 || ids) && (
                    <label className={cn(check, "text-xs")}>
                      <input
                        type="checkbox"
                        aria-label={title + " limit channels"}
                        checked={!!ids}
                        onChange={(e) =>
                          setEvent(key, {
                            channel_ids: e.target.checked ? [] : undefined,
                          })
                        }
                      />
                      Limit channels
                    </label>
                  )}
                  {ids && (
                    <div className="w-full">
                      {destinations.map((c) => (
                        <label
                          className={cn(check, "[overflow-wrap:anywhere]")}
                          key={c.id}
                        >
                          <input
                            type="checkbox"
                            aria-label={title + " to " + c.name}
                            checked={ids.includes(c.id)}
                            onChange={() =>
                              setEvent(key, { channel_ids: toggle(ids, c.id) })
                            }
                          />
                          {c.name}
                        </label>
                      ))}
                      {!destinations.some(
                        (c) => c.enabled && ids.includes(c.id),
                      ) && (
                        <p className="text-xs text-warning">
                          No active external channel selected.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
