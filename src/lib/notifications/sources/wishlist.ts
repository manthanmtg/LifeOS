import { ObjectId, type Db } from "mongodb";
import type {
  NotificationCandidate,
  NotificationSource,
  NotificationSourceContext,
} from "../contracts";
import { getCalendarDateInTimezone, isCandidateDue } from "../time";

const moduleType = "wishlist_item";

const active = { module_type: moduleType, "payload.status": "wanted" };

export async function currentWishTitle(
  db: Db,
  source: NotificationCandidate["source"],
) {
  if (!ObjectId.isValid(source.document_id)) return;
  const record = await db
    .collection<{ payload: { title: string } }>("content")
    .findOne(
      {
        ...active,
        _id: new ObjectId(source.document_id),
        "payload.reminder_date": source.event_date,
      },
      { projection: { "payload.title": 1 } },
    );
  return record?.payload.title;
}

function reminders(
  { db }: NotificationSourceContext,
  from: string,
  until: string,
) {
  return db
    .collection<{
      payload: { title: string; reminder_date: string };
    }>("content")
    .find(
      {
        ...active,
        "payload.reminder_date": {
          $gte: from,
          $lte: until,
        },
      },
      { projection: { "payload.title": 1, "payload.reminder_date": 1 } },
    );
}

export const wishlistNotificationSource: NotificationSource = {
  moduleType,
  async collectCandidates(context) {
    if (context.systemConfig.moduleRegistry?.wishlist?.enabled === false)
      return { candidates: [], items_skipped: 0 };
    const { now, settings } = context;
    const from = getCalendarDateInTimezone(
      new Date(now.getTime() - settings.catchUpHours * 3600000),
      settings.timezone,
    );
    const today = getCalendarDateInTimezone(now, settings.timezone);
    const records = await reminders(context, from, today).toArray();
    const candidates: NotificationCandidate[] = [];
    const dueByDate = new Map<string, boolean>();
    let items_skipped = 0;
    for (const { _id, payload } of records) {
      const date = payload.reminder_date;
      if (!payload.title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        items_skipped++;
        continue;
      }
      const candidate: NotificationCandidate = {
        source: {
          module_type: moduleType,
          document_id: String(_id),
          event: "wish_reminder",
          event_date: date,
        },
        scheduled_date: date,
        offset_days: 0,
        message: {
          title: "Wishlist reminder",
          body: payload.title,
          url: "/admin/wishlist?wish=" + String(_id),
        },
      };
      if (!dueByDate.has(date))
        dueByDate.set(date, isCandidateDue(candidate, settings, now));
      if (dueByDate.get(date)) candidates.push(candidate);
    }
    return { candidates, items_skipped };
  },
  async getActivationSummary(context) {
    const today = getCalendarDateInTimezone(
      context.now,
      context.settings.timezone,
    );
    const count =
      context.systemConfig.moduleRegistry?.wishlist?.enabled === false
        ? 0
        : await context.db.collection("content").countDocuments({
            ...active,
            "payload.reminder_date": { $gte: today },
          });
    return {
      module_type: moduleType,
      label: "Wishlist reminders",
      eligible_count: count,
      explicit_count: count,
      inherited_count: 0,
    };
  },
};
