import {
  normalizePeopleSettings,
  resolvePeopleBirthdayNotificationPreferences,
  resolvePeopleContactReminderNotificationPreferences,
  getBirthdayNotificationRule,
  getContactReminderNotificationRule,
} from "@/lib/notifications/people-preferences";
import type { PersonPayload } from "@/modules/people/types";
import { getBirthdayOccurrenceDate } from "@/modules/people/birthday";
import type { Db } from "mongodb";
import { shift, distance } from "./period";
import { dueDay } from "./reminders";

export async function loadPeopleSettings(db: Db) {
  const system = await db
    .collection<{ _id: string; peopleSettings?: unknown }>("system")
    .findOne({ _id: "global" }, { projection: { peopleSettings: 1 } });
  return normalizePeopleSettings(system?.peopleSettings);
}

export function contactDates(
  p: {
    relationship?: PersonPayload["relationship"];
    notifications?: unknown;
    birthday?: string;
    last_contacted?: string;
    interactions?: { date: string }[];
  },
  today: string,
  settings = normalizePeopleSettings(undefined),
) {
  const prefs = {
    relationship: p.relationship ?? "friend",
    notifications: p.notifications as PersonPayload["notifications"],
  };
  const birthday = getBirthdayNotificationRule(
    resolvePeopleBirthdayNotificationPreferences(prefs, settings).preferences,
  );
  const contact = getContactReminderNotificationRule(
    resolvePeopleContactReminderNotificationPreferences(prefs, settings)
      .preferences,
  );
  let birthdayDate: string | undefined;
  if (birthday && p.birthday) {
    const year = Number(today.slice(0, 4));
    const date = getBirthdayOccurrenceDate(p.birthday, year);
    const next =
      date && date < today
        ? getBirthdayOccurrenceDate(p.birthday, year + 1)
        : date;
    if (next && distance(today, next) <= Math.max(30, ...birthday.offsets_days))
      birthdayDate = next;
  }
  let last = dueDay(p.last_contacted);
  for (const interaction of p.interactions ?? []) {
    const date = dueDay(interaction.date);
    if (date && (!last || date > last)) last = date;
  }
  return {
    last,
    birthday: birthdayDate,
    contact:
      last && contact?.cadence_days
        ? shift(last, contact.cadence_days)
        : undefined,
  };
}
