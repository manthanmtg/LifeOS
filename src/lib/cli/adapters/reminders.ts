import { z } from "zod";
import { ReminderSchema } from "@/lib/schemas";
import type { SystemConfig } from "@/lib/types";
import { validateIanaTimezone } from "@/lib/notifications/time";
import { moduleDestinations } from "@/lib/notifications/destinations";
import {
  completeReminderInZone,
  inMinutes,
  snoozeReminder,
} from "@/modules/reminders/schedule";
import { MAX_ALERT_MINUTES } from "@/modules/reminders/alerts";
import { CliErrors, zodDetails } from "../errors";
import {
  fetchContentPage,
  filterFingerprint,
  decodeCursor,
  parseLimit,
  projectRecord,
} from "../version";
import {
  casUpdateRecord,
  createContentAdapter,
  loadTypedRecord,
  normalizeCliDate,
  parseBooleanFilter,
  parseDeclaredFilters,
  parseEnumFilter,
  type ContentActionContext,
} from "./content";

const instant = z.iso
  .datetime({ offset: true })
  .refine(
    (value) => Number.isFinite(Date.parse(value)),
    "Use a timestamp with Z or a UTC offset.",
  );
export const ReminderCreate = ReminderSchema.extend({
  due_at: instant,
  completed_at: instant.nullable().optional(),
  original_due_at: instant.nullable().optional(),
});
export const ReminderUpdate = ReminderCreate.partial().extend({
  alert_offsets_minutes: ReminderSchema.shape.alert_offsets_minutes.nullable(),
  repeat_alert_minutes: ReminderSchema.shape.repeat_alert_minutes.nullable(),
  channel_ids: ReminderSchema.shape.channel_ids.nullable(),
});
export const ReminderComplete = z.strictObject({
  timezone: z
    .string()
    .max(100)
    .refine(validateIanaTimezone, "Use an IANA time zone.")
    .optional(),
});
export const ReminderSnooze = z
  .strictObject({
    minutes: z.int().min(1).max(MAX_ALERT_MINUTES).optional(),
    until: instant.optional(),
  })
  .refine(
    (v) => (v.minutes === undefined) !== (v.until === undefined),
    "Provide either minutes or until.",
  );

function validate<T>(schema: z.ZodType<T>, input: unknown) {
  const parsed = schema.safeParse(input);
  if (!parsed.success)
    throw CliErrors.validationFailed(
      "Invalid reminder input.",
      zodDetails(parsed.error),
    );
  return parsed.data;
}

function normalize(ctx: ContentActionContext, update: boolean) {
  const input = ctx.body?.input;
  if (!input) return ctx;
  validate(update ? ReminderUpdate : ReminderCreate, input);
  // Use only supplied fields. Parsing a PATCH through Zod defaults would
  // otherwise reset flags and preferences that the caller never touched.
  const next = { ...input };
  for (const key of ["due_at", "completed_at", "original_due_at"]) {
    const time = next[key];
    if (typeof time === "string") next[key] = new Date(time).toISOString();
  }
  if (update) {
    for (const key of [
      "repeat_alert_minutes",
      "alert_offsets_minutes",
      "channel_ids",
    ]) {
      if (next[key] === null) next[key] = undefined;
    }
    if (next.due_at && !("original_due_at" in next))
      next.original_due_at = null;
  }
  return { ...ctx, body: { ...ctx.body, input: next } };
}

function dateBound(value: string, edge: "start" | "end") {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) && !instant.safeParse(value).success)
    throw CliErrors.invalidInput(
      "Use YYYY-MM-DD or a timestamp with Z or a UTC offset.",
    );
  return normalizeCliDate(value, edge);
}

export const reminderFilters = [
  "completed",
  "flagged",
  "notify",
  "repeat",
  "from",
  "to",
  "search",
];
async function list(ctx: ContentActionContext) {
  const filters = parseDeclaredFilters(ctx.query, reminderFilters);
  const fingerprint = filterFingerprint(filters);
  const token = ctx.query.get("cursor");
  const extraFilter: Record<string, unknown> = {};
  const done = parseBooleanFilter("completed", filters.completed);
  if (done !== undefined)
    extraFilter["payload.completed_at"] = done ? { $ne: null } : null;
  for (const key of ["flagged", "notify"]) {
    const value = parseBooleanFilter(key, filters[key]);
    if (value !== undefined) extraFilter["payload." + key] = value;
  }
  const repeat = parseEnumFilter("repeat", filters.repeat, [
    "none",
    "daily",
    "weekly",
  ]);
  if (repeat) extraFilter["payload.repeat"] = repeat;
  const from = filters.from && dateBound(filters.from, "start");
  const to = filters.to && dateBound(filters.to, "end");
  if (from && to && from > to)
    throw CliErrors.invalidInput(
      "The start of the range cannot follow its end.",
    );
  if (from || to)
    extraFilter["payload.due_at"] = {
      ...(from && { $gte: from }),
      ...(to && { $lte: to }),
    };
  if (filters.search) {
    if (filters.search.length > 180)
      throw CliErrors.invalidInput("Search is limited to 180 characters.");
    const match = {
      $regex: filters.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      $options: "i",
    };
    extraFilter.$or = [{ "payload.title": match }, { "payload.notes": match }];
  }
  const { records, nextCursor } = await fetchContentPage(ctx.db, {
    resource: "reminders",
    moduleType: "reminder",
    limit: parseLimit(ctx.query.get("limit")),
    cursor: token ? decodeCursor(token, "reminders", fingerprint) : undefined,
    fingerprint,
    extraFilter,
  });
  return { data: records.map((r) => projectRecord(r)), nextCursor };
}

async function workspace(ctx: ContentActionContext) {
  return ctx.db.collection<SystemConfig>("system").findOne({ _id: "global" });
}

async function change(
  ctx: ContentActionContext,
  action: "complete" | "snooze" | "reopen",
) {
  const record = await loadTypedRecord(ctx.db, "reminder", ctx.id);
  const current = validate(ReminderSchema, record.payload);
  const now = new Date();
  const input = ctx.body?.input ?? {};
  let next;
  if (action === "reopen") {
    validate(z.strictObject({}), input);
    if (!current.completed_at)
      throw CliErrors.conflict("This reminder is already open.");
    next = { ...current, completed_at: null };
  } else {
    if (current.completed_at)
      throw CliErrors.conflict("This reminder is already complete.");
    if (action === "complete") {
      const { timezone } = validate(ReminderComplete, input);
      const zone =
        timezone ??
        (current.repeat === "none"
          ? undefined
          : (await workspace(ctx))?.notificationSettings?.timezone) ??
        "UTC";
      next = completeReminderInZone(current, now, zone);
    } else {
      const { minutes, until } = validate(ReminderSnooze, input);
      const base = Math.max(+now, Date.parse(current.due_at));
      const date = until
        ? new Date(until)
        : inMinutes(new Date(base), minutes!);
      if (+date <= base)
        throw CliErrors.invalidInput(
          "Snooze until a time later than both now and the current deadline.",
        );
      next = snoozeReminder(current, date);
    }
  }
  return {
    data: await casUpdateRecord(ctx.db, record, ctx.body?.version, {
      payload: validate(ReminderSchema, next),
    }),
  };
}

export function createRemindersAdapter() {
  const crud = createContentAdapter({
    resource: "reminders",
    contentType: "reminder",
  });
  return {
    ...crud,
    list,
    create: async (ctx: ContentActionContext) =>
      crud.create(normalize(ctx, false)),
    update: async (ctx: ContentActionContext) =>
      crud.update(normalize(ctx, true)),
    complete: (ctx: ContentActionContext) => change(ctx, "complete"),
    reopen: (ctx: ContentActionContext) => change(ctx, "reopen"),
    snooze: (ctx: ContentActionContext) => change(ctx, "snooze"),
    async destinations(ctx: ContentActionContext) {
      const system = await workspace(ctx);
      if (!system) throw CliErrors.conflict("Workspace not initialized.");
      return {
        data: await moduleDestinations(ctx.db, system, "reminder", "due"),
      };
    },
  };
}
