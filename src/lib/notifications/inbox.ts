import { ObjectId, type Db } from "mongodb";
import type { ContentDocument } from "@/lib/types";
import { ReminderSchema, type Reminder } from "@/lib/schemas";
import { distance, shift } from "@/lib/dashboard/period";
import {
  utcToZonedInput,
  zonedTimeToUtc,
} from "@/modules/expenses/lib/timezone";
import {
  inMinutes,
  snoozeReminder,
  toggleComplete,
} from "@/modules/reminders/schedule";
import type {
  InboxAction,
  InboxPage,
  NotificationCandidate,
} from "./contracts";
import { NOTIFICATION_DELIVERY_TTL_DAYS } from "./contracts";
import { keyForChannel } from "./delivery-key";
import { localLink } from "./messages";
import { currentReminderTitle } from "./sources/reminders";

interface Notice {
  _id: string;
  source: NotificationCandidate["source"];
  title: string;
  body: string;
  href: string;
  created_at: string;
  visible_at: string;
  expires: Date;
  read: boolean;
  dismissed?: boolean;
  resolved?: boolean;
}
export const inboxCollection = (db: Db) =>
  db.collection<Notice>("notification_inbox");

export async function recordInbox(
  db: Db,
  candidates: NotificationCandidate[],
  now: Date,
) {
  if (!candidates.length) return 0;
  const records: Notice[] = [];
  for (const candidate of candidates) {
    const { source, message } = candidate;
    if (
      source.module_type === "reminder" &&
      !(await currentReminderTitle(db, source, now))
    )
      continue;
    records.push({
      _id: keyForChannel(candidate, "inbox"),
      source,
      title: message.title,
      body: message.body,
      href: localLink({ source, message_snapshot: message }),
      read: false,
      created_at: now.toISOString(),
      visible_at: now.toISOString(),
      expires: new Date(
        now.getTime() + NOTIFICATION_DELIVERY_TTL_DAYS * 86400000,
      ),
    });
  }
  if (!records.length) return 0;
  const inbox = inboxCollection(db);
  const written = await inbox.bulkWrite(
    records.map((row) => ({
      updateOne: {
        filter: { _id: row._id },
        update: { $setOnInsert: row },
        upsert: true,
      },
    })),
    { ordered: false },
  );
  return written.upsertedCount;
}
function visible(now: Date) {
  return {
    dismissed: { $ne: true },
    visible_at: { $lte: now.toISOString() },
    expires: { $gt: now },
  };
}
export async function inboxPage(
  db: Db,
  now: Date,
  view: string,
  cursor?: string,
): Promise<InboxPage> {
  const coll = inboxCollection(db);
  const filter = visible(now);
  const unread = await coll.countDocuments({ ...filter, read: false });
  if (view === "count") return { items: [], unread };
  const [at, id] = cursor?.split("|") ?? [];
  const rows = await coll
    .find({
      ...filter,
      ...(view === "unread" ? { read: false } : {}),
      ...(at && id
        ? {
            $or: [
              { visible_at: { $lt: at } },
              { visible_at: at, _id: { $lt: id } },
            ],
          }
        : {}),
    })
    .sort({ visible_at: -1, _id: -1 })
    .limit(21)
    .toArray();
  // A reminder can also be edited, completed or removed outside the inbox.
  // Keep the historical notice, but only offer actions for its live occurrence.
  const pending = rows
    .slice(0, 20)
    .filter(
      (row) =>
        row.source.module_type === "reminder" &&
        !row.resolved &&
        ObjectId.isValid(row.source.document_id),
    );
  if (pending.length) {
    const active = await db
      .collection<ContentDocument<Reminder>>("content")
      .find(
        {
          _id: {
            $in: pending.map((row) => new ObjectId(row.source.document_id)),
          },
          module_type: "reminder",
          "payload.notify": true,
          "payload.completed_at": null,
        },
        { projection: { "payload.due_at": 1 } },
      )
      .toArray();
    const due = new Map(
      active.map((item) => [String(item._id), Date.parse(item.payload.due_at)]),
    );
    for (const row of pending) {
      row.resolved =
        due.get(row.source.document_id) !==
        Number(row.source.event.split("_")[1]);
    }
  }
  const last = rows[19];
  return {
    unread,
    items: rows
      .slice(0, 20)
      .map(
        ({ _id, source, title, body, href, created_at, read, resolved }) => ({
          id: _id,
          module_type: source.module_type,
          title,
          body,
          href,
          created_at,
          read,
          resolved,
        }),
      ),
    next: rows.length > 20 ? last.visible_at + "|" + last._id : undefined,
  };
}

// Use the same wall clock as the browser's reminder editor, including DST.
function complete(payload: Reminder, now: Date, zone: string) {
  if (payload.repeat === "none") return toggleComplete(payload, now);
  const original = utcToZonedInput(
    payload.original_due_at ?? payload.due_at,
    zone,
  );
  const day = original.slice(0, 10);
  const step = payload.repeat === "daily" ? 1 : 7;
  const elapsed = distance(
    day,
    utcToZonedInput(now.toISOString(), zone).slice(0, 10),
  );
  const every = (n: number) =>
    zonedTimeToUtc(shift(day, n * step) + original.slice(10), zone);
  const n = Math.max(1, Math.floor(elapsed / step));
  const next = every(n);
  return {
    ...payload,
    due_at: Date.parse(next) <= now.getTime() ? every(n + 1) : next,
    original_due_at: null,
  };
}

export async function actOnNotice(
  db: Db,
  now: Date,
  action: InboxAction,
  id: string,
  zone: string,
) {
  const inbox = inboxCollection(db);
  if (action === "read_all") {
    await inbox.updateMany(
      { ...visible(now), read: false },
      { $set: { read: true } },
    );
    return true;
  }
  const row = await inbox.findOne({ _id: id, ...visible(now) });
  if (!row) return false;
  const source = row.source;
  if (
    action === "complete" ||
    (action === "snooze" && source.module_type === "reminder")
  ) {
    if (
      row.resolved ||
      source.module_type !== "reminder" ||
      !ObjectId.isValid(source.document_id)
    )
      return false;
    const due = Number(source.event.split("_")[1]);
    const reminders = db.collection<ContentDocument<Reminder>>("content");
    const filter = {
      _id: new ObjectId(source.document_id),
      module_type: "reminder",
      "payload.notify": true,
      "payload.completed_at": null,
      "payload.due_at": new Date(due).toISOString(),
    };
    const item = await reminders.findOne(filter);
    if (!item) return false;
    const payload = ReminderSchema.parse(item.payload);
    const next =
      action === "complete"
        ? complete(payload, now, zone)
        : snoozeReminder(payload, inMinutes(new Date(Math.max(+now, due)), 10));
    const changed = await reminders.updateOne(
      { ...filter, updated_at: item.updated_at },
      { $set: { payload: next, updated_at: now.toISOString() } },
    );
    if (!changed.matchedCount) return false;
    await inbox.updateMany(
      {
        "source.module_type": "reminder",
        "source.document_id": source.document_id,
        "source.event": { $regex: "^due_" + due + "(_|$)" },
      },
      { $set: { read: true, resolved: true } },
    );
  } else {
    const change =
      action === "snooze"
        ? { visible_at: inMinutes(now, 10).toISOString(), read: false }
        : action === "dismiss"
          ? { dismissed: true, read: true }
          : { read: action === "read" };
    await inbox.updateOne({ _id: id }, { $set: change });
  }
  return true;
}
