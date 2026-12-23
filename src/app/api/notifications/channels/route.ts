import type { ModuleDestinations } from "@/lib/notifications/contracts";
import {
  eventEnabled,
  eventName,
  sourceCatalog,
  isSourceId,
  sourceRoute,
} from "@/lib/notifications/catalog";
import { moduleEnabled } from "@/lib/notifications/routing";
import { getDb } from "@/lib/mongodb";
import { ApiError, ApiSuccess, ApiValidationError } from "@/lib/api-response";
import type { SystemConfig } from "@/lib/types";
import { requireNotificationAdmin } from "@/lib/notifications/api-auth";
import {
  encryptCredential,
  isNotificationEncryptionReady,
} from "@/lib/notifications/crypto";
import { runtimeConfig, testChannel } from "@/lib/notifications/channel-config";
import {
  ChannelCreateSchema,
  NotificationSettingsSchema,
} from "@/lib/notifications/schemas";
import {
  createNotificationChannel,
  listNotificationChannels,
  toNotificationChannelDto,
} from "@/lib/notifications/repositories";

export async function POST(request: Request) {
  if (!(await requireNotificationAdmin())) {
    return ApiError("Unauthorized", 401);
  }

  try {
    const body = await request.json().catch(() => ({}));
    const parsed = ChannelCreateSchema.safeParse(body);
    if (!parsed.success) return ApiValidationError(parsed.error.format());

    const db = await getDb();
    const systemConfig = await db
      .collection<SystemConfig>("system")
      .findOne({ _id: "global" });

    if (!isNotificationEncryptionReady(systemConfig)) {
      return ApiError(
        "NOTIFICATION_ENCRYPTION_KEY is required before connecting channels",
        503,
      );
    }

    const data = parsed.data;
    const secret =
      data.adapter_type === "telegram" ? data.bot_token : data.webhook_url;
    let config;
    try {
      config = await testChannel(
        data.adapter_type,
        runtimeConfig(
          data.adapter_type,
          secret,
          data.adapter_type === "telegram" ? data.chat_id : undefined,
        ),
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Connection test failed";
      return ApiError(message, 400);
    }

    const now = new Date().toISOString();
    const channel = await createNotificationChannel(db, {
      adapter_type: data.adapter_type,
      name: parsed.data.name,
      enabled: data.enabled ?? data.adapter_type === "telegram",
      config,
      credentials: encryptCredential(secret, systemConfig),
      last_tested_at: now,
      last_test_status: "success",
      created_at: now,
      updated_at: now,
    });

    return ApiSuccess(toNotificationChannelDto(channel), 201);
  } catch (error) {
    console.error("POST /api/notifications/channels failed:", error);
    return ApiError("Failed to create notification channel", 500);
  }
}

// Item editors need only their module's destinations, never credential metadata or activity.
export async function GET(request: Request) {
  if (!(await requireNotificationAdmin())) return ApiError("Unauthorized", 401);
  const query = new URL(request.url).searchParams;
  const source = query.get("source");
  if (!source || !isSourceId(source))
    return ApiError("Unknown notification source", 400);
  try {
    const db = await getDb();
    const systemConfig = await db
      .collection<SystemConfig>("system")
      .findOne({ _id: "global" });
    if (!systemConfig) return ApiError("Workspace not initialized", 409);
    const settings = NotificationSettingsSchema.parse(
      systemConfig.notificationSettings ?? {},
    );
    const route = sourceRoute(settings, source);
    const family =
      query.get("event") ?? eventName(sourceCatalog[source].events[0]);
    if (!sourceCatalog[source].events.map(eventName).includes(family))
      return ApiError("Unsupported event", 400);
    const rule = route.events?.[family];
    const inbox = !!settings.inbox && route.inbox !== false;
    const encrypted = isNotificationEncryptionReady(systemConfig);
    const channels = await listNotificationChannels(db);
    return ApiSuccess<ModuleDestinations>({
      global_enabled: settings.enabled && (inbox || encrypted),
      module_enabled:
        moduleEnabled(systemConfig, source) &&
        route.enabled &&
        eventEnabled(source, route, family),
      ...(inbox ? { inbox: true } : {}),
      channels: channels
        .filter(
          (c) =>
            (!route.channel_ids || route.channel_ids.includes(String(c._id))) &&
            (!rule?.channel_ids || rule.channel_ids.includes(String(c._id))),
        )
        .map((c) => ({
          id: String(c._id),
          name: c.name,
          adapter_type: c.adapter_type,
          enabled: encrypted && c.enabled,
        })),
    });
  } catch {
    return ApiError("Cannot load module destinations", 500);
  }
}
