import type { Db } from "mongodb";
import type { SystemConfig } from "@/lib/types";
import type { ModuleDestinations } from "./contracts";
import { type SourceId, eventEnabled, sourceRoute } from "./catalog";
import { moduleEnabled } from "./routing";
import { NotificationSettingsSchema } from "./schemas";
import { isNotificationEncryptionReady } from "./crypto";
import { listNotificationChannels } from "./repositories";

// Item editors and CLI clients receive the same permitted destinations, never credentials.
export async function moduleDestinations(
  db: Db,
  systemConfig: SystemConfig,
  source: SourceId,
  family: string,
): Promise<ModuleDestinations> {
  const settings = NotificationSettingsSchema.parse(
    systemConfig.notificationSettings ?? {},
  );
  const route = sourceRoute(settings, source);
  const rule = route.events?.[family];
  const inbox = !!settings.inbox && route.inbox !== false;
  const encrypted = isNotificationEncryptionReady(systemConfig);
  const channels = await listNotificationChannels(db);
  return {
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
  };
}
