import { ObjectId, type Db } from "mongodb";
import type { ContentDocument } from "@/lib/types";
import type { Reminder } from "@/lib/schemas";
import type { NotificationCandidate, NotificationSource } from "../contracts";
import { getCalendarDateInTimezone } from "../time";

const active = {
  module_type: "reminder",
  "payload.notify": true,
  "payload.completed_at": null,
};

// A snooze to another time on the same day is a new delivery.
function event(due: string) {
  return "due_" + Date.parse(due);
}

export const reminderNotificationSource: NotificationSource = {
  moduleType: "reminder",
  isDue(candidate, settings, now) {
    const due = Number(candidate.source.event.slice("due_".length));
    const age = now.getTime() - due;
    return (
      age >= 0 &&
      age <= settings.catchUpHours * 3600000 &&
      getCalendarDateInTimezone(new Date(due), settings.timezone) ===
        candidate.scheduled_date
    );
  },
  async collectCandidates({ db, settings, now, systemConfig }) {
    const candidates: NotificationCandidate[] = [];
    if (systemConfig.moduleRegistry?.reminders?.enabled === false)
      return { candidates, items_skipped: 0 };

    const from = new Date(now.getTime() - settings.catchUpHours * 3600000);
    const records = await db
      .collection<ContentDocument<Reminder>>("content")
      .find(
        {
          ...active,
          "payload.due_at": {
            $gte: from.toISOString(),
            $lte: now.toISOString(),
          },
        },
        { projection: { "payload.title": 1, "payload.due_at": 1 } },
      )
      .toArray();
    for (const { _id, payload } of records) {
      const due = new Date(payload.due_at);
      if (!Number.isFinite(due.getTime()) || !payload.title) continue;
      const day = getCalendarDateInTimezone(due, settings.timezone);
      candidates.push({
        source: {
          module_type: "reminder",
          document_id: String(_id),
          event: event(payload.due_at),
          event_date: day,
        },
        scheduled_date: day,
        offset_days: 0,
        message: {
          title: payload.title,
          body:
            "Reminder · " +
            due.toLocaleString("en", {
              timeZone: settings.timezone,
              dateStyle: "medium",
              timeStyle: "short",
            }),
        },
      });
    }
    return { candidates, items_skipped: records.length - candidates.length };
  },
  async getActivationSummary({ db, systemConfig }) {
    const count =
      systemConfig.moduleRegistry?.reminders?.enabled === false
        ? 0
        : await db.collection("content").countDocuments(active);
    return {
      module_type: "reminder",
      label: "Reminders",
      eligible_count: count,
      explicit_count: count,
      inherited_count: 0,
    };
  },
};

// A queued retry may outlive the original reminder or its alert preference.
export async function currentReminderTitle(
  db: Db,
  source: NotificationCandidate["source"],
) {
  if (!ObjectId.isValid(source.document_id)) return;
  const record = await db
    .collection<ContentDocument<Reminder>>("content")
    .findOne(
      {
        ...active,
        _id: new ObjectId(source.document_id),
      },
      { projection: { "payload.title": 1, "payload.due_at": 1 } },
    );
  if (record && event(record.payload.due_at) === source.event)
    return record.payload.title;
}
