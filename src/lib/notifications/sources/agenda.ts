import {
  milestones,
  ScheduleSchema,
  scheduleProjection,
} from "@/lib/insurance/model";
import type { Filter } from "mongodb";
import { z } from "zod";
import { nextInstallment } from "@/lib/dashboard/emi";
import { calendar } from "@/lib/dashboard/period";
import { dueDay, healthDates, vehicleDates } from "@/lib/dashboard/reminders";
import {
  CompassTaskSchema,
  EmiLoanSchema,
  HealthProfileSchema,
  TodoSchema,
  VehicleSchema,
} from "@/lib/schemas";
import type { ContentDocument } from "@/lib/types";
import { LendingLoanSchema, outstanding } from "@/modules/lending/model";
import {
  eventEnabled,
  eventFamily,
  leadDays,
  sourceCatalog,
  sourceRoute,
  type SourceId,
} from "../catalog";
import type {
  NotificationCandidate,
  NotificationMessage,
  NotificationSource,
  NotificationSourceContext,
} from "../contracts";
import { addDaysToCalendarDate } from "../time";

type Occurrence = {
  event: string;
  date: string;
  message: NotificationMessage;
  scheduled_at?: string;
  once?: boolean;
};

type Schedule = {
  today: string;
  day: ReturnType<typeof calendar>;
  settings: NotificationSourceContext["systemConfig"];
};

// Count each obligation once for settings. Only dispatch expands it into lead
// days. The shared router decides which scheduled times are currently eligible.
function agendaSource<T>({
  moduleType,
  schema,
  filter,
  projection,
  occurrences,
}: {
  moduleType: SourceId;
  schema: z.ZodType<T>;
  filter?: Filter<ContentDocument>;
  projection?: Record<string, number>;
  occurrences: (
    payload: T,
    record: ContentDocument,
    schedule: Schedule,
  ) => Occurrence[];
}): NotificationSource {
  async function read(context: NotificationSourceContext, summary: boolean) {
    const route = sourceRoute(context.settings, moduleType);
    const candidates: NotificationCandidate[] = [];
    let items_skipped = 0,
      eligible_count = 0;
    if (
      moduleType === "health_profile" &&
      !route.events?.refill?.enabled &&
      !route.events?.appointment?.enabled
    ) {
      return { candidates, items_skipped, eligible_count };
    }
    const day = calendar(context.settings.timezone);
    const schedule = {
      day,
      today: day(context.now),
      settings: context.systemConfig,
    };
    const offsets = new Set(route.offsets_days ?? leadDays[moduleType] ?? [0]);
    const records = await context.db
      .collection<ContentDocument>("content")
      .find({ module_type: moduleType, ...filter }, { projection })
      .toArray();
    for (const record of records) {
      const parsed = schema.safeParse(record.payload);
      if (!record._id || !parsed.success) {
        items_skipped++;
        continue;
      }
      const seen = new Set<string>();
      for (const item of occurrences(parsed.data, record, schedule)) {
        const family = eventFamily(moduleType, item.event);
        if (!family || !eventEnabled(moduleType, route, family)) continue;
        const key = item.event + ":" + item.date;
        if (seen.has(key)) continue;
        seen.add(key);
        eligible_count++;
        if (summary) continue;
        for (const offset_days of item.once || item.scheduled_at
          ? [0]
          : offsets) {
          candidates.push({
            source: {
              module_type: moduleType,
              document_id: String(record._id),
              event: item.event,
              event_date: item.date,
            },
            scheduled_date: addDaysToCalendarDate(item.date, -offset_days),
            ...(item.scheduled_at && { scheduled_at: item.scheduled_at }),
            offset_days,
            message: {
              url: "/admin/" + sourceCatalog[moduleType].slug,
              ...item.message,
            },
          });
        }
      }
    }
    return { candidates, items_skipped, eligible_count };
  }
  return {
    moduleType,
    async collectCandidates(context) {
      const { candidates, items_skipped } = await read(context, false);
      return { candidates, items_skipped };
    },
    async getActivationSummary(context) {
      const { eligible_count } = await read(context, true);
      return {
        module_type: moduleType,
        label: sourceCatalog[moduleType].label,
        eligible_count,
        explicit_count: 0,
        inherited_count: eligible_count,
      };
    },
  };
}

// A condition such as "in review" has no independent timestamp. Anchor it
// to the saved change so subsequent scans don't create a new event each day.
function onChange(
  record: ContentDocument,
  day: Schedule["day"],
  event: string,
  message: NotificationMessage,
): Occurrence[] {
  const changed = new Date(record.updated_at || record.created_at);
  if (!Number.isFinite(changed.getTime())) return [];
  return [
    { event, date: day(changed), scheduled_at: changed.toISOString(), message },
  ];
}

const vehicle = agendaSource({
  moduleType: "vehicle",
  schema: VehicleSchema.pick({
    name: true,
    insurance_expiry: true,
    pollution_certificate_expiry: true,
    next_service_due: true,
    next_service_odometer: true,
    odometer_reading: true,
    odometer_unit: true,
  }).extend({
    // Older documents without IDs use the dashboard's deterministic index.
    documents: VehicleSchema.shape.documents
      .unwrap()
      .element.extend({
        id: z.string().trim().min(1).max(100).optional(),
      })
      .array()
      .default([]),
  }),
  projection: { "payload.service_records": 0, "payload.fuel_logs": 0 },
  occurrences(payload, record, { today, day }) {
    const result: Occurrence[] = [];
    for (const { key, date, detail } of vehicleDates(payload, today)) {
      if (!date) {
        result.push(
          ...onChange(
            record,
            day,
            "service_odometer:" + payload.next_service_odometer,
            {
              title: payload.name + " is due for service",
              body: `Mileage reached ${payload.next_service_odometer} ${payload.odometer_unit}`,
            },
          ),
        );
        continue;
      }
      if (date < today) continue;
      const event =
        key === "insurance"
          ? "insurance_expiry"
          : key === "pollution"
            ? "emissions_expiry"
            : key.startsWith("service:")
              ? "service_due"
              : key.replace(/^document:/, "document_expiry:");
      result.push({
        event,
        date,
        message: {
          title: payload.name + " · " + detail,
          body: (event === "service_due" ? "Service due " : "Expires ") + date,
        },
      });
    }
    return result;
  },
});

const emi = agendaSource({
  moduleType: "emi_loan",
  schema: EmiLoanSchema,
  filter: { "payload.status": { $nin: ["closed", "archived"] } },
  projection: { "payload.documents": 0, "payload.payments.receipt_url": 0 },
  occurrences(payload, record, { today, settings }) {
    const config = settings["emi-tracker"] as
      | { roundingDecimals?: number }
      | undefined;
    const decimals = config?.roundingDecimals ?? 2;
    const row = nextInstallment(
      { ...record, _id: String(record._id), payload },
      today,
      decimals,
    );
    if (!row) return [];
    // Payoff is projected by the amortization schedule. Don't claim a payment
    // happened or send an additional installment alert for the final row.
    const final = row.closing_balance <= 10 ** -decimals;
    const date = row.due_date.slice(0, 10);
    return [
      {
        event: final ? "loan_completion" : "installment_due:" + row.index,
        date,
        message: {
          title:
            payload.title + (final ? " · Final EMI" : " · EMI " + row.index),
          body: `${payload.currency} ${row.emi} scheduled for ${date}`,
          url: `/admin/emi-tracker?loan=${record._id}&section=schedule`,
        },
      },
    ];
  },
});

function deadline(
  date: string,
  today: string,
  title: string,
  kind: "task" | "repayment",
): Occurrence[] {
  const overdue = date < today;
  return [
    {
      event: kind + (overdue ? "_overdue" : "_due"),
      // One overdue occurrence on the first day after the deadline.
      date: overdue ? addDaysToCalendarDate(date, 1) : date,
      once: overdue,
      message: {
        title,
        body: (overdue ? "Overdue · Was due " : "Due ") + date,
      },
    },
  ];
}

const lending = agendaSource({
  moduleType: "lending_loan",
  schema: LendingLoanSchema,
  filter: { "payload.due_on": { $exists: true } },
  occurrences(payload, _record, { today }) {
    if (!payload.due_on || outstanding(payload) <= 0) return [];
    return deadline(
      payload.due_on,
      today,
      "Repayment from " + payload.borrower_name,
      "repayment",
    );
  },
});

const todo = agendaSource({
  moduleType: "todo",
  schema: TodoSchema,
  filter: {
    "payload.completed": { $ne: true },
    "payload.due_date": { $exists: true },
  },
  occurrences(payload, _record, { today, day }) {
    if (payload.completed || !payload.due_date) return [];
    // Calendar form dates are UTC midnight. Dashboard capture saves local noon.
    const date = payload.due_date.endsWith("T00:00:00.000Z")
      ? payload.due_date.slice(0, 10)
      : day(payload.due_date);
    return deadline(date, today, payload.title, "task");
  },
});

const compass = agendaSource({
  moduleType: "compass_task",
  schema: CompassTaskSchema.pick({
    title: true,
    status: true,
    priority: true,
    target_date: true,
  }),
  filter: { "payload.status": { $ne: "done" } },
  projection: {
    "payload.comments": 0,
    "payload.checklist": 0,
    "payload.description": 0,
  },
  occurrences(payload, record, { day }) {
    if (payload.status === "done") return [];
    const date = dueDay(payload.target_date);
    const title = payload.title;
    const url = `/admin/compass?id=${record._id}`;
    if (payload.status === "review") {
      return onChange(record, day, "review", {
        title,
        url,
        body: date ? "Ready for review · Due " + date : "Ready for review",
      });
    }
    if (!date) return [];
    const critical = payload.priority === "p1";
    return [
      {
        event: critical ? "critical_deadline" : "task_due",
        date,
        message: {
          title,
          url,
          body: (critical ? "P1 deadline · " : "Compass deadline · ") + date,
        },
      },
    ];
  },
});

export const agendaSources: NotificationSource[] = [
  agendaSource({
    moduleType: "insurance_policy",
    schema: ScheduleSchema,
    filter: { "payload.notify": true, "payload.archived": { $ne: true } },
    projection: scheduleProjection,
    occurrences(policy, record, { today }) {
      return milestones(policy, today)
        .filter((item) => item.date >= today)
        .map(({ date, kind }) => ({
          event:
            kind === "Follow-up"
              ? "claim_follow_up"
              : kind === "Money-back"
                ? "money_back"
                : kind.toLowerCase(),
          date,
          message: {
            title:
              "Insurance · " +
              (kind === "Follow-up"
                ? "Claim follow-up"
                : kind === "Waiting"
                  ? "Waiting period begins"
                  : kind),
            body: "Scheduled for " + date,
            url: "/admin/insurance?id=" + record._id,
          },
        }));
    },
  }),
  vehicle,
  emi,
  lending,
  todo,
  compass,
];

export const healthAgendaSource: NotificationSource = agendaSource({
  moduleType: "health_profile",
  schema: HealthProfileSchema.pick({
    name: true,
    medications: true,
    visits: true,
  }),
  projection: {
    "payload.name": 1,
    "payload.medications.id": 1,
    "payload.medications.name": 1,
    "payload.medications.status": 1,
    "payload.medications.refill_date": 1,
    "payload.medications.end_date": 1,
    "payload.visits.id": 1,
    "payload.visits.date": 1,
    "payload.visits.type": 1,
  },
  occurrences(payload, record, { today }) {
    const result: Occurrence[] = [];
    for (const { key, date, tab, title } of healthDates(payload, today)) {
      if (date < today || tab === "vaccinations") continue;
      const refill = tab === "medications";
      result.push({
        event: key.replace(
          /^(med|visit):/,
          refill ? "refill:" : "appointment:",
        ),
        date,
        message: {
          title:
            payload.name + (refill ? " · Medication refill" : " · Appointment"),
          body: title + " · " + date,
          url: `/admin/health?id=${record._id}&tab=${tab}`,
        },
      });
    }
    return result;
  },
});
