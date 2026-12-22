import { sourceIds } from "./catalog";
import { z } from "zod";

import {
  DEFAULT_NOTIFICATION_SETTINGS,
  type NotificationSettings,
} from "./contracts";
import { validateIanaTimezone } from "./time";

const ObjectIdStringSchema = z
  .string()
  .trim()
  .regex(/^[a-f\d]{24}$/i, "Must be a valid ObjectId")
  .toLowerCase();

const CalendarDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Must be YYYY-MM-DD")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return (
      !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
    );
  }, "Must be a valid calendar date");

const UrlSchema = z
  .string()
  .trim()
  .url("Must be a valid URL")
  .max(2048)
  .regex(/^https?:\/\//i, "Must be an HTTP or HTTPS URL");

const NotificationEventSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9_-]+$/, "Event must be lowercase slug text");

const NotificationMessageSchema = z.object({
  title: z.string().trim().min(1).max(512),
  body: z.string().trim().min(1).max(3000),
  url: z
    .union([
      UrlSchema,
      z
        .string()
        .max(2048)
        .regex(/^\/admin\/[a-z0-9-]+(?:\?[^\s\\]*)?$/),
    ])
    .optional(),
});

const NotificationRuleSchema = z
  .object({
    event: NotificationEventSchema,
    offsets_days: z
      .array(z.number().int().min(0).max(365))
      .min(1)
      .max(10)
      .transform((offsets) => [...offsets].sort((a, b) => a - b)),
    channel_ids: z.array(ObjectIdStringSchema).min(1).max(20).optional(),
    cadence_days: z.number().int().min(1).max(3650).optional(),
  })
  .superRefine((rule, ctx) => {
    if (new Set(rule.offsets_days).size !== rule.offsets_days.length) {
      ctx.addIssue({
        code: "custom",
        path: ["offsets_days"],
        message: "Offsets must be unique",
      });
    }
  });

export const NotificationPreferencesSchema = z
  .object({
    enabled: z.boolean(),
    rules: z.array(NotificationRuleSchema).max(10),
    disabled_events: z.array(NotificationEventSchema).max(10).optional(),
  })
  .superRefine((preferences, ctx) => {
    const disabledEvents = preferences.disabled_events ?? [];

    if (
      preferences.enabled &&
      preferences.rules.length === 0 &&
      disabledEvents.length === 0
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["rules"],
        message:
          "Enabled preferences require at least one rule or disabled event",
      });
    }

    const events = preferences.rules.map((rule) => rule.event);
    if (new Set(events).size !== events.length) {
      ctx.addIssue({
        code: "custom",
        path: ["rules"],
        message: "Each notification event may appear only once",
      });
    }

    if (new Set(disabledEvents).size !== disabledEvents.length) {
      ctx.addIssue({
        code: "custom",
        path: ["disabled_events"],
        message: "Disabled events must be unique",
      });
    }

    const eventSet = new Set(events);
    const disabledAndConfigured = disabledEvents.find((event) =>
      eventSet.has(event),
    );
    if (disabledAndConfigured) {
      ctx.addIssue({
        code: "custom",
        path: ["disabled_events"],
        message: "Disabled events cannot also have notification rules",
      });
    }
  });

export const NotificationCandidateSchema = z.object({
  source: z.object({
    module_type: z.string().trim().min(1).max(100),
    document_id: z.string().trim().min(1).max(100),
    event: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .regex(/^[^\r\n]+$/),
    event_date: CalendarDateSchema,
  }),
  scheduled_date: CalendarDateSchema,
  offset_days: z.number().int().min(0).max(3650),
  channel_ids: z.array(ObjectIdStringSchema).min(1).max(20).optional(),
  message: NotificationMessageSchema,
});

const RoutesSchema = z.partialRecord(
  z.enum(sourceIds),
  z.strictObject({
    enabled: z.boolean(),
    channel_ids: z
      .array(ObjectIdStringSchema)
      .max(20)
      .refine((ids) => new Set(ids).size === ids.length, "Duplicate channels")
      .optional(),
  }),
);
export const NotificationSettingsSchema: z.ZodType<NotificationSettings> = z
  .object({
    routes: RoutesSchema.optional(),
    enabled: z.boolean().default(DEFAULT_NOTIFICATION_SETTINGS.enabled),
    timezone: z
      .string()
      .trim()
      .min(1)
      .default(DEFAULT_NOTIFICATION_SETTINGS.timezone)
      .refine(validateIanaTimezone, "Must be a valid IANA timezone"),
    deliveryHour: z
      .number()
      .int()
      .min(0)
      .max(23)
      .default(DEFAULT_NOTIFICATION_SETTINGS.deliveryHour),
    catchUpHours: z
      .number()
      .int()
      .min(1)
      .max(168)
      .default(DEFAULT_NOTIFICATION_SETTINGS.catchUpHours),
  })
  .transform((settings) => ({
    ...settings,
    catchUpHours: DEFAULT_NOTIFICATION_SETTINGS.catchUpHours,
  }));

export const NotificationSettingsUpdateSchema = z
  .object({
    routes: RoutesSchema.optional(),
    enabled: z.boolean().optional(),
    timezone: z
      .string()
      .trim()
      .min(1)
      .refine(validateIanaTimezone, "Must be a valid IANA timezone")
      .optional(),
    deliveryHour: z.number().int().min(0).max(23).optional(),
  })
  .strict();

export const TelegramChannelCreateSchema = z
  .object({
    adapter_type: z.literal("telegram"),
    enabled: z.boolean().optional(),
    name: z.string().trim().min(1).max(100),
    bot_token: z
      .string()
      .trim()
      .min(10)
      .max(300)
      .regex(/^\d+:[a-zA-Z0-9_-]+$/),
    chat_id: z.string().trim().min(1).max(100),
  })
  .strict();

export const TelegramChannelUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    enabled: z.boolean().optional(),
    bot_token: z
      .string()
      .trim()
      .min(10)
      .max(300)
      .regex(/^\d+:[a-zA-Z0-9_-]+$/)
      .optional(),
    chat_id: z.string().trim().min(1).max(100).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one channel field is required",
  });

export const webhookSchemas = {
  slack: z
    .string()
    .trim()
    .max(512)
    .regex(
      /^https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+$/,
      "Enter a Slack incoming webhook URL",
    ),
  discord: z
    .string()
    .trim()
    .max(512)
    .regex(
      /^https:\/\/discord\.com\/api\/webhooks\/\d+\/[A-Za-z0-9_-]+$/,
      "Enter a Discord webhook URL",
    ),
};
const webhookFields = {
  name: z.string().trim().min(1).max(100),
  enabled: z.boolean().optional(),
};
export const ChannelCreateSchema = z.discriminatedUnion("adapter_type", [
  TelegramChannelCreateSchema,
  z.strictObject({
    ...webhookFields,
    adapter_type: z.literal("slack"),
    webhook_url: webhookSchemas.slack,
  }),
  z.strictObject({
    ...webhookFields,
    adapter_type: z.literal("discord"),
    webhook_url: webhookSchemas.discord,
  }),
]);
export function channelUpdateSchema(
  type: keyof typeof webhookSchemas | "telegram",
) {
  if (type === "telegram") return TelegramChannelUpdateSchema;
  return z
    .strictObject({
      ...webhookFields,
      name: webhookFields.name.optional(),
      webhook_url: webhookSchemas[type].optional(),
    })
    .refine((data) => Object.keys(data).length > 0);
}
