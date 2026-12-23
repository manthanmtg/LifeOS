import type { Db } from "mongodb";
import { renewalRemindersEnabled } from "@/modules/recurring-expenses/analytics";
import { contactDates, loadPeopleSettings } from "./people";
import {
  dueDay,
  healthDates,
  vehicleDates,
  type HealthDates,
  type VehicleDates,
} from "./reminders";
import { nextInstallment } from "./emi";
import {
  milestones,
  ScheduleSchema,
  scheduleFields,
} from "@/lib/insurance/model";
import { sources, recentSources, continueStatus } from "./contracts";
import type { PersonPayload } from "@/modules/people/types";
import {
  getCoverageStatus,
  type WarrantyCoverageLike,
} from "@/lib/warranty/coverage";

import type { EmiLoan } from "@/modules/emi-tracker/types";
import { calendar, distance, shift, type Period } from "./period";

type Fields = HealthDates &
  VehicleDates & {
    is_read?: boolean;
    target_date?: string;
    priority?: string;
    reminder_enabled?: boolean;
    borrower_name?: string;
    relationship?: PersonPayload["relationship"];
    interactions?: { date: string }[];
    last_contacted?: string;
    name?: string;
    title?: string;
    completed?: boolean;
    completed_at?: string;
    due_at?: string;
    flagged?: boolean;
    due_date?: string;
    status?: string;
    next_due?: string;
    next_renewal_date?: string;
    enable_reminders?: boolean;
    notifications?: { enabled?: boolean };
    is_active?: boolean;
    birthday?: string;
    archived?: boolean;
    ownership_status?: string;
    coverages?: WarrantyCoverageLike[];
    date?: string;
    end_date?: string;
    start?: string | null;
    duration_minutes?: number;
    completions?: { date: string; count: number }[];
    due_on?: string;
    principal?: number;
    repayments?: { amount: number }[];
  };
type RecordRow = {
  _id: string;
  module_type: keyof typeof sources;
  payload: Fields;
  created_at: string;
};
export type Signal = {
  id: string;
  module: string;
  title: string;
  detail: string;
  date?: string;
  task?: string;
  href?: string;
  priority?: boolean;
  count: number;
};
const projection = Object.fromEntries(
  [
    "name",
    "title",
    "completed",
    "completed_at",
    "due_at",
    "flagged",
    "due_date",
    "status",
    "next_due",
    "next_renewal_date",
    "enable_reminders",
    "notifications.enabled",
    "is_active",
    "birthday",
    "is_read",
    "target_date",
    "priority",
    "reminder_enabled",
    "borrower_name",
    "relationship",
    "last_contacted",
    "interactions.date",
    "notifications.rules.event",
    "notifications.rules.cadence_days",
    "notifications.rules.offsets_days",
    "notifications.disabled_events",
    "medications.id",
    "medications.name",
    "medications.end_date",
    "vaccinations.id",
    "vaccinations.name",
    "vaccinations.dose_label",
    "vaccinations.reminder_enabled",
    "vaccinations.reminder_offsets_days",
    "visits.id",
    "visits.type",
    "visits.date",
    "odometer_reading",
    "next_service_odometer",
    "documents.id",
    "documents.title",
    "documents.type",
    "documents.expiry_date",
    "coverages.id",
    "coverages.reminder_enabled",
    "coverages.reminder_offsets_days",
    "medications.status",
    "medications.refill_date",
    "vaccinations.next_due",
    "next_service_due",
    "insurance_expiry",
    "pollution_certificate_expiry",
    "archived",
    "ownership_status",
    "coverages.label",
    "coverages.start_date",
    "coverages.end_date",
    "coverages.archived",
    "date",
    "end_date",
    "start",
    "duration_minutes",
    "completions.date",
    "completions.count",
    "due_on",
    "principal",
    "repayments.amount",
    ...scheduleFields,
  ].map((k) => ["payload." + k, 1]),
);
export function summarize(
  rows: RecordRow[],
  today: string,
  range: Period,
  zone: string,
  peopleSettings?: Awaited<ReturnType<typeof loadPeopleSettings>>,
  loans: EmiLoan[] = [],
) {
  const day = calendar(zone);
  const queue: Signal[] = [],
    agenda: Signal[] = [];
  const activity = { tasks: 0, ideas: 0, workouts: 0, minutes: 0, habits: 0 };
  const step = Math.ceil(range.days / 62);
  const bins = Array<number>(Math.ceil(range.days / step)).fill(0);
  function track(value?: string, count = 1) {
    if (!value) return false;
    const key = day(value);
    if (key < range.from || key > range.to) return false;
    bins[Math.floor(distance(range.from, key) / step)] += count;
    return true;
  }
  const reviewIds: string[] = [];
  let pending = 0;
  const renewals: Signal[] = [];
  for (const { _id, module_type: type, payload: p, created_at } of rows) {
    const slug = sources[type],
      id = String(_id);
    const name = p.name || p.title;
    function schedule(
      raw: string | undefined,
      title: string,
      detail: string,
      key = detail,
      options: { attention?: boolean; href?: string; priority?: boolean } = {},
    ) {
      const date = dueDay(raw);
      if (!date) return;
      const item: Signal = {
        id: [slug, id, key, date].join(":"),
        module: slug,
        date,
        title,
        detail,
        count: 1,
        href: options.href,
        priority: options.priority,
      };
      if (slug === "recurring-expenses" && date < today) renewals.push(item);
      else if (date <= today || options.attention) queue.push(item);
      else agenda.push(item);
    }
    switch (type) {
      case "calendar_event": {
        const first = dueDay(p.date),
          last = dueDay(p.end_date);
        if (!first || !last || first > last || last < today) break;
        const date = first < today ? today : first;
        const detail = first < today ? "Ongoing" : p.start || "All day";
        schedule(date, name || "Event", "Calendar · " + detail, "event", {
          href: "/admin/calendar?date=" + date,
        });
        break;
      }
      case "reminder": {
        if (
          !p.completed_at &&
          p.due_at &&
          Number.isFinite(Date.parse(p.due_at))
        ) {
          const time = new Date(p.due_at).toLocaleTimeString("en", {
            timeZone: zone,
            hour: "numeric",
            minute: "2-digit",
          });
          schedule(
            day(p.due_at),
            name || "Reminder",
            "Reminder · " + time,
            "due",
            { priority: p.flagged },
          );
        }
        break;
      }
      case "todo": {
        if (p.completed) {
          if (track(p.completed_at)) activity.tasks++;
          break;
        }
        pending++;
        const date =
          dueDay(p.due_date) && p.due_date
            ? p.due_date.endsWith("T00:00:00.000Z")
              ? p.due_date.slice(0, 10)
              : day(p.due_date)
            : undefined;
        const task = {
          id: "todo:" + id + ":" + (date ?? ""),
          module: slug,
          title: name || "Task",
          detail: "Pending task",
          date,
          task: id,
          count: 1,
        };
        if (date && date > today) agenda.push(task);
        else queue.push(task);
        break;
      }
      case "compass_task": {
        if (p.status === "done") break;
        const href = "/admin/compass?id=" + encodeURIComponent(id);
        const review = p.status === "review",
          critical = p.priority === "p1";
        const detail = review
          ? "Compass review"
          : critical
            ? "Compass · P1"
            : "Compass deadline";
        const date = dueDay(p.target_date);
        if (date)
          schedule(date, name || "Compass task", detail, "target", {
            href,
            attention: review || critical,
            priority: critical,
          });
        else if (review || critical)
          queue.push({
            id: slug + ":" + id + ":" + p.status,
            href,
            module: slug,
            title: name || "Compass task",
            detail,
            priority: critical,
            count: 1,
          });
        break;
      }
      case "reading_item":
        if (!p.is_read && p.priority === "high")
          queue.push({
            id: slug + ":" + id,
            module: slug,
            title: name || "Reading",
            detail: "High priority · Unread",
            count: 1,
          });
        break;
      case "idea":
        if (p.status === "raw" || p.status === "exploring") reviewIds.push(id);
        if (track(created_at)) activity.ideas++;
        break;
      case "maintenance_task":
        if (
          p.reminder_enabled !== false &&
          p.status !== "completed" &&
          p.status !== "skipped"
        )
          schedule(p.next_due, name || "Maintenance", "Maintenance");
        break;
      case "recurring_expense":
        if (p.is_active && renewalRemindersEnabled(p))
          schedule(p.next_renewal_date, name || "Renewal", "Renewal");
        break;
      case "lending_loan":
        if (
          (p.principal || 0) >
          (p.repayments || []).reduce((a, b) => a + b.amount, 0)
        )
          schedule(
            p.due_on,
            p.borrower_name || "Loan repayment",
            "Loan repayment",
          );
        break;
      case "health_profile":
        for (const event of healthDates(p, today)) {
          schedule(
            event.date,
            event.title,
            event.detail + " · " + (name || "Health"),
            event.key,
            {
              href:
                "/admin/health?id=" +
                encodeURIComponent(id) +
                "&tab=" +
                event.tab,
              attention: event.attention,
              priority: event.attention,
            },
          );
        }
        break;
      case "person": {
        const dates = contactDates(p, today, peopleSettings);
        schedule(dates.birthday, name || "Contact", "Birthday");
        schedule(dates.contact, name || "Contact", "Check in");
        break;
      }
      case "vehicle":
        for (const event of vehicleDates(p, today)) {
          if (event.date)
            schedule(event.date, name || "Vehicle", event.detail, event.key);
          else
            queue.push({
              id: slug + ":" + id + ":" + event.key,
              module: slug,
              title: name || "Vehicle",
              detail: event.detail,
              count: 1,
              priority: true,
            });
        }
        break;
      case "insurance_policy": {
        const parsed = ScheduleSchema.safeParse(p);
        if (parsed.success)
          for (const { date, kind, index } of milestones(parsed.data, today)) {
            schedule(date, name || "Insurance", kind, kind + (index ?? ""), {
              href: "/admin/insurance?id=" + id,
            });
          }
        break;
      }
      case "warranty_item":
        if (
          !p.archived &&
          (!p.ownership_status || p.ownership_status === "owned")
        )
          p.coverages?.forEach((c, index) => {
            if (
              c.archived ||
              c.reminder_enabled === false ||
              !dueDay(c.end_date)
            )
              return;
            const status = getCoverageStatus(c, today);
            if (
              status.status === "expiring" ||
              status.status === "active" ||
              status.status === "upcoming"
            )
              schedule(
                c.end_date,
                name || "Warranty",
                "Warranty expires · " + c.label,
                c.id || String(index),
              );
          });
        break;
      case "fitness_workout":
        if (track(p.date)) {
          activity.workouts++;
          activity.minutes += p.duration_minutes || 0;
        }
        break;
      case "habit":
        p.completions?.forEach((c) => {
          if (track(c.date, c.count)) activity.habits += c.count;
        });
        break;
    }
  }
  if (renewals.length) {
    renewals.sort((a, b) => a.id.localeCompare(b.id));
    const first = renewals.reduce((a, b) => (a.date! <= b.date! ? a : b));
    queue.push(
      renewals.length === 1
        ? first
        : {
            ...first,
            id: "renewals:" + renewals.map((i) => i.id).join("|"),
            count: renewals.length,
            title: "Review " + renewals.length + " renewals",
            detail: "Oldest scheduled date",
          },
    );
  }
  for (const loan of loans) {
    const due = nextInstallment(loan, today);
    if (!due) continue;
    const date = due.due_date.slice(0, 10);
    (date === today ? queue : agenda).push({
      module: "emi-tracker",
      title: loan.payload.title,
      date,
      id: "emi:" + loan._id + ":" + date,
      count: 1,
      detail: "Scheduled EMI",
    });
  }
  const reviews = reviewIds.length;
  if (reviews)
    queue.push({
      id: "ideas:" + reviewIds.sort().join("|"),
      module: "ideas",
      href: "/admin/ideas?view=review",
      title: "Review " + reviews + (reviews === 1 ? " idea" : " ideas"),
      detail: "Raw and exploring",
      count: reviews,
    });
  const order = (a: Signal, b: Signal) =>
    (a.date || "9999").localeCompare(b.date || "9999") ||
    Number(!!b.task) - Number(!!a.task) ||
    a.title.localeCompare(b.title) ||
    a.id.localeCompare(b.id);
  const rank = (s: Signal) =>
    s.date && s.date <= today ? (s.priority ? 0 : 1) : s.priority ? 2 : 3;
  return {
    pending,
    reviews,
    overdue: queue
      .filter((i) => i.date && i.date < today)
      .reduce((n, i) => n + i.count, 0),
    queue: queue.sort((a, b) => rank(a) - rank(b) || order(a, b)),
    agenda: agenda.sort(order),
    activity,
    bins,
    step,
  };
}

export async function getBriefing(
  db: Db,
  modules: Set<string>,
  range: Period,
  zone: string,
  now: Date,
) {
  const coll = db.collection("content"),
    today = calendar(zone)(now);
  const types = Object.entries(sources)
    .filter(([, slug]) => modules.has(slug))
    .map(([type]) => type);
  const recent = Object.entries(recentSources)
    .filter(([, slug]) => modules.has(slug))
    .map(([type]) => type as keyof typeof recentSources);
  const [rows, latest, loans, peopleSettings] = await Promise.all([
    types.length
      ? coll
          .find<RecordRow>(
            {
              module_type: { $in: types },
              $or: [
                {
                  module_type: {
                    $nin: [
                      "calendar_event",
                      "reminder",
                      "todo",
                      "fitness_workout",
                      "reading_item",
                    ],
                  },
                },
                {
                  module_type: "reading_item",
                  "payload.priority": "high",
                  "payload.is_read": { $ne: true },
                },
                {
                  module_type: "calendar_event",
                  "payload.end_date": { $gte: today },
                },
                { module_type: "reminder", "payload.completed_at": null },
                { module_type: "todo", "payload.completed": { $ne: true } },
                {
                  module_type: "todo",
                  "payload.completed_at": {
                    $gte: shift(range.from, -1),
                    $lt: shift(range.to, 2),
                  },
                },
                {
                  module_type: "fitness_workout",
                  "payload.date": { $gte: range.from, $lte: range.to },
                },
              ],
            },
            { projection: { module_type: 1, created_at: 1, ...projection } },
          )
          .toArray()
      : [],
    recent.length
      ? coll
          .find<{
            _id: string;
            module_type: keyof typeof recentSources;
            payload: { title?: string; name?: string };
            updated_at: string;
          }>(
            {
              $or: recent.map((type) => ({
                module_type: type,
                ...(continueStatus[type]
                  ? { "payload.status": continueStatus[type] }
                  : {}),
              })),
            },
            {
              projection: {
                module_type: 1,
                updated_at: 1,
                "payload.title": 1,
                "payload.name": 1,
              },
            },
          )
          .sort({ updated_at: -1 })
          .limit(3)
          .toArray()
      : [],
    modules.has("emi-tracker")
      ? coll
          .find<EmiLoan>(
            { module_type: "emi_loan", "payload.status": "active" },
            {
              projection: {
                "payload.documents": 0,
                "payload.payments.receipt_url": 0,
              },
            },
          )
          .toArray()
      : [],
    modules.has("people") ? loadPeopleSettings(db) : undefined,
  ]);
  const summary = summarize(rows, today, range, zone, peopleSettings, loans);
  return {
    ...summary,
    asOf: now.toISOString(),
    today,
    period: range,
    zone,
    recent: latest.map((d) => ({
      id: String(d._id),
      module: recentSources[d.module_type],
      title: d.payload.title || d.payload.name || "Untitled",
      updated: d.updated_at,
    })),
  };
}
export type Briefing = Awaited<ReturnType<typeof getBriefing>>;
