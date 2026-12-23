import { ObjectId, type Db } from "mongodb";
import type { ContentDocument } from "@/lib/types";
import type { Reminder } from "@/lib/schemas";
import { MAX_ALERT_MINUTES } from "@/modules/reminders/alerts";
import type { NotificationCandidate, NotificationSource } from "../contracts";
import { getCalendarDateInTimezone } from "../time";

const active = {
  module_type: "reminder",
  "payload.notify": true,
  "payload.completed_at": null,
};
const projection = {
  updated_at: 1,
  "payload.title": 1,
  "payload.due_at": 1,
  "payload.original_due_at": 1,
  "payload.alert_offsets_minutes": 1,
  "payload.repeat_alert_minutes": 1,
  "payload.channel_ids": 1,
};

const minute = 60_000;

// Preserve the due-only ledger key. Distinguish every other slot by its
// scheduled time, even if multiple runs happen on the same local date.
function event(due: number, scheduled: number) {
  return "due_" + due + (scheduled === due ? "" : "_" + scheduled);
}

function eventTime(value: string) {
  const match = /^due_(-?\d+)(?:_(-?\d+))?$/.exec(value);
  return match ? Number(match[2] ?? match[1]) : NaN;
}

// Keep only the latest applicable slot. Never replay a backlog of follow-ups
// or send an advance notice after the deadline. Snooze pauses all alerts
// until the new due time, even for a reminder with only advance notices.
function latestSlot(
  { payload, updated_at }: ContentDocument<Reminder>,
  now: number,
) {
  const due = Date.parse(payload.due_at);
  if (!Number.isFinite(due) || !Number.isFinite(now)) return;
  const offsets = payload.original_due_at
    ? [0]
    : (payload.alert_offsets_minutes ?? [0]);
  if (!Array.isArray(offsets)) return;
  if (now < due) {
    // Skip notices whose time had already passed when the reminder was saved.
    const saved = Date.parse(updated_at);
    let latest: number | undefined;
    for (const offset of offsets) {
      if (
        !Number.isInteger(offset) ||
        offset <= 0 ||
        offset > MAX_ALERT_MINUTES
      )
        continue;
      const at = due - offset * minute;
      if (at > now || at < saved) continue;
      if (latest === undefined || at > latest) latest = at;
    }
    return latest;
  }
  const repeat = payload.repeat_alert_minutes;
  if (
    repeat &&
    Number.isInteger(repeat) &&
    repeat > 0 &&
    repeat <= MAX_ALERT_MINUTES
  ) {
    const interval = repeat * minute;
    const elapsed = Math.floor((now - due) / interval);
    if (elapsed > 0) return due + elapsed * interval;
  }
  if (offsets.includes(0)) return due;
}

export const reminderNotificationSource: NotificationSource = {
  moduleType: "reminder",
  isDue(candidate, settings, now) {
    const at = eventTime(candidate.source.event);
    const age = now.getTime() - at;
    return (
      age >= 0 &&
      age <= settings.catchUpHours * 3600000 &&
      (!candidate.scheduled_at || Date.parse(candidate.scheduled_at) === at) &&
      getCalendarDateInTimezone(new Date(at), settings.timezone) ===
        candidate.scheduled_date
    );
  },
  async collectCandidates({ db, settings, now, systemConfig }) {
    const candidates: NotificationCandidate[] = [];
    if (systemConfig.moduleRegistry?.reminders?.enabled === false)
      return { candidates, items_skipped: 0 };

    const from = now.getTime() - settings.catchUpHours * 3600000;
    const records = await db
      .collection<ContentDocument<Reminder>>("content")
      .find(
        {
          ...active,
          $or: [
            {
              "payload.due_at": {
                $gte: new Date(from).toISOString(),
                $lte: now.toISOString(),
              },
            },
            {
              "payload.due_at": {
                $gt: now.toISOString(),
                $lte: new Date(
                  now.getTime() + MAX_ALERT_MINUTES * minute,
                ).toISOString(),
              },
              "payload.alert_offsets_minutes": { $gt: 0 },
              "payload.original_due_at": null,
            },
            {
              "payload.due_at": { $lt: new Date(from).toISOString() },
              "payload.repeat_alert_minutes": { $gt: 0 },
            },
          ],
        },
        { projection },
      )
      .toArray();
    let items_skipped = 0;
    for (const record of records) {
      const { _id, payload } = record;
      const due = new Date(payload.due_at);
      if (!Number.isFinite(due.getTime()) || !payload.title) {
        items_skipped++;
        continue;
      }
      const at = latestSlot(record, now.getTime());
      if (at === undefined || at < from) continue;
      const scheduled = new Date(at);
      const day = getCalendarDateInTimezone(scheduled, settings.timezone);
      const label =
        at < due.getTime()
          ? "Upcoming"
          : at > due.getTime()
            ? "Still due"
            : "Reminder";
      candidates.push({
        source: {
          module_type: "reminder",
          document_id: String(_id),
          event: event(due.getTime(), at),
          event_date: day,
        },
        scheduled_date: day,
        scheduled_at: scheduled.toISOString(),
        offset_days: 0,
        ...(payload.channel_ids && { channel_ids: payload.channel_ids }),
        message: {
          title: payload.title,
          url: "/admin/reminders?reminder=" + String(_id),
          body:
            label +
            " · " +
            due.toLocaleString("en", {
              timeZone: settings.timezone,
              dateStyle: "medium",
              timeStyle: "short",
            }),
        },
      });
    }
    return { candidates, items_skipped };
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
  now?: Date,
  channelId?: string,
) {
  if (!ObjectId.isValid(source.document_id)) return;
  const record = await db
    .collection<ContentDocument<Reminder>>("content")
    .findOne(
      {
        ...active,
        _id: new ObjectId(source.document_id),
      },
      { projection },
    );
  if (!record) return;
  const { payload } = record;
  if (
    channelId &&
    payload.channel_ids &&
    !payload.channel_ids.includes(channelId)
  )
    return;
  const at = latestSlot(record, now?.getTime() ?? eventTime(source.event));
  if (
    at !== undefined &&
    event(Date.parse(payload.due_at), at) === source.event
  )
    return payload.title;
}
