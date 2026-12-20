import type { Db } from "mongodb";
import { getBirthdayDetails } from "@/modules/people/insights";
import {
  getCoverageStatus,
  type WarrantyCoverageLike,
} from "@/lib/warranty/coverage";
import { calculateQuickStats } from "@/modules/emi-tracker/lib/emi-utils";
import type { EmiLoan } from "@/modules/emi-tracker/types";
import { calendar, distance, shift, type Period } from "./period";

const sources = {
  todo: "todo",
  idea: "ideas",
  maintenance_task: "maintenance",
  recurring_expense: "recurring-expenses",
  health_profile: "health",
  person: "people",
  vehicle: "vehicle",
  warranty_item: "warranty",
  fitness_workout: "fitness",
  habit: "habits",
  lending_loan: "lending",
} as const;
const recentSources = {
  deck: "slides",
  bill: "bills",
  whiteboard_note: "whiteboard",
  blog_post: "blog",
  book: "bookshelf",
  binge_item: "binge",
} as const;
type Fields = {
  name?: string;
  title?: string;
  completed?: boolean;
  completed_at?: string;
  due_date?: string;
  status?: string;
  next_due?: string;
  next_renewal_date?: string;
  is_active?: boolean;
  birthday?: string;
  medications?: { status: string; refill_date?: string }[];
  vaccinations?: { next_due?: string }[];
  next_service_due?: string;
  insurance_expiry?: string;
  pollution_certificate_expiry?: string;
  archived?: boolean;
  ownership_status?: string;
  coverages?: WarrantyCoverageLike[];
  date?: string;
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
  count: number;
};
const projection = Object.fromEntries(
  [
    "name",
    "title",
    "completed",
    "completed_at",
    "due_date",
    "status",
    "next_due",
    "next_renewal_date",
    "is_active",
    "birthday",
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
    "duration_minutes",
    "completions.date",
    "completions.count",
    "due_on",
    "principal",
    "repayments.amount",
  ].map((k) => ["payload." + k, 1]),
);
export function summarize(
  rows: RecordRow[],
  today: string,
  range: Period,
  zone: string,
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
  let reviews = 0,
    pending = 0;
  const grouped = new Map<string, Signal>();
  for (const { _id, module_type: type, payload: p, created_at } of rows) {
    const slug = sources[type],
      id = String(_id);
    const name = p.name || p.title;
    function schedule(raw: string | undefined, title: string, detail: string) {
      if (!raw || !Number.isFinite(Date.parse(raw))) return;
      const date = day(raw);
      const item = {
        id: id + detail + date,
        module: slug,
        date,
        title,
        detail,
        count: 1,
      };
      if (date >= today) {
        agenda.push(item);
        return;
      }
      const key = slug + detail;
      const group = grouped.get(key);
      if (!group) grouped.set(key, item);
      else {
        group.count++;
        if (date < group.date!) group.date = date;
      }
    }
    switch (type) {
      case "todo": {
        if (p.completed) {
          if (track(p.completed_at)) activity.tasks++;
          break;
        }
        pending++;
        const date = p.due_date ? day(p.due_date) : undefined;
        const task = {
          id,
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
      case "idea":
        if (p.status === "raw" || p.status === "exploring") reviews++;
        if (track(created_at)) activity.ideas++;
        break;
      case "maintenance_task":
        if (p.status !== "completed" && p.status !== "skipped")
          schedule(p.next_due, name || "Maintenance", "Maintenance");
        break;
      case "recurring_expense":
        if (p.is_active)
          schedule(p.next_renewal_date, name || "Renewal", "Renewal");
        break;
      case "lending_loan":
        if (
          (p.principal || 0) >
          (p.repayments || []).reduce((a, b) => a + b.amount, 0)
        )
          schedule(p.due_on, "Loan repayment", "Lending");
        break;
      case "health_profile":
        p.medications?.forEach((m) => {
          if (m.status === "active")
            schedule(m.refill_date, "Medication refill", "Refill");
        });
        p.vaccinations?.forEach((v) =>
          schedule(v.next_due, "Vaccination due", "Vaccination"),
        );
        break;
      case "person": {
        const birthday = getBirthdayDetails(
          p.birthday,
          new Date(today + "T12:00:00"),
        );
        if (birthday?.isUpcoming)
          schedule(
            shift(today, birthday.daysUntil),
            name || "Contact",
            "Birthday",
          );
        break;
      }
      case "vehicle":
        schedule(p.next_service_due, "Vehicle service", "Service");
        schedule(p.insurance_expiry, "Vehicle insurance", "Insurance");
        schedule(
          p.pollution_certificate_expiry,
          "Emissions certificate",
          "Certificate",
        );
        break;
      case "warranty_item":
        if (
          !p.archived &&
          (!p.ownership_status || p.ownership_status === "owned")
        )
          p.coverages?.forEach((c) => {
            if (
              !c.archived &&
              getCoverageStatus(c, today).status === "expiring"
            )
              schedule(c.end_date, name || c.label, "Warranty expires");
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
  for (const item of grouped.values()) {
    const label =
      item.module === "recurring-expenses"
        ? "renewals"
        : item.detail.toLowerCase() + " items";
    queue.push({
      ...item,
      id: item.module + item.detail + item.date + item.count,
      title: item.count > 1 ? "Review " + item.count + " " + label : item.title,
      detail: item.count > 1 ? "Oldest scheduled date" : item.detail,
    });
  }
  if (reviews)
    queue.push({
      id: "ideas" + reviews,
      module: "ideas",
      title: "Review " + reviews + (reviews === 1 ? " idea" : " ideas"),
      detail: "Raw and exploring",
      count: reviews,
    });
  const order = (a: Signal, b: Signal) =>
    (a.date || "9999").localeCompare(b.date || "9999") ||
    Number(!!b.task) - Number(!!a.task) ||
    a.title.localeCompare(b.title);
  return {
    pending,
    reviews,
    overdue: queue
      .filter((i) => i.date && i.date < today)
      .reduce((n, i) => n + i.count, 0),
    queue: queue.sort(order).slice(0, 20),
    agenda: agenda.sort(order).slice(0, 20),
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
    .map(([type]) => type);
  const [rows, latest, loans] = await Promise.all([
    types.length
      ? coll
          .find<RecordRow>(
            {
              module_type: { $in: types },
              $or: [
                { module_type: { $nin: ["todo", "fitness_workout"] } },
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
            { module_type: { $in: recent } },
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
          .limit(5)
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
  ]);
  const summary = summarize(rows, today, range, zone);
  const next = calculateQuickStats(loans, now, 2).nearestDue;
  if (next) {
    summary.agenda.push({
      module: "emi-tracker",
      title: next.loan.payload.title,
      date: next.row.due_date.slice(0, 10),
      id: String(next.loan._id),
      count: 1,
      detail: "EMI payment",
    });
    summary.agenda.sort((a, b) => a.date!.localeCompare(b.date!));
  }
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
