import { workerHealth } from "@/lib/notifications/worker";
import { appOrigin } from "@/lib/notifications/messages";
import { moduleEnabled } from "@/lib/notifications/routing";
import { sourceCatalog, isSourceId } from "@/lib/notifications/catalog";
import { getDb } from "@/lib/mongodb";
import { ApiError, ApiSuccess } from "@/lib/api-response";
import type { SystemConfig } from "@/lib/types";
import { requireNotificationAdmin } from "@/lib/notifications/api-auth";
import { getNotificationEncryptionStatus } from "@/lib/notifications/crypto";
import { NotificationSettingsSchema } from "@/lib/notifications/schemas";
import {
  ensureNotificationIndexes,
  getNotificationDeliveryOverview,
  getRecentNotificationDeliveries,
  listNotificationChannels,
  toNotificationChannelDto,
} from "@/lib/notifications/repositories";
import { notificationSources } from "@/lib/notifications/sources/registry";

export async function GET() {
  if (!(await requireNotificationAdmin())) {
    return ApiError("Unauthorized", 401);
  }

  try {
    const db = await getDb();
    await ensureNotificationIndexes(db);

    const systemConfig = await db
      .collection<SystemConfig>("system")
      .findOne({ _id: "global" });
    const settings = NotificationSettingsSchema.parse(
      systemConfig?.notificationSettings ?? {},
    );
    if (!systemConfig) return ApiError("Workspace not initialized", 409);
    const encryptionStatus = getNotificationEncryptionStatus(systemConfig);
    const now = new Date();
    const [channels, deliveryOverview, recentDeliveries, sources] =
      await Promise.all([
        listNotificationChannels(db),
        getNotificationDeliveryOverview(db),
        getRecentNotificationDeliveries(db, 20),
        Promise.all(
          notificationSources.map(async (source) => {
            const id = source.moduleType;
            if (!isSourceId(id))
              throw new Error("Unregistered notification source");
            const module_enabled = moduleEnabled(systemConfig, id);
            try {
              return {
                ...(await source.getActivationSummary({
                  db,
                  now,
                  systemConfig,
                  settings,
                })),
                module_enabled,
              };
            } catch {
              return {
                module_type: id,
                label: sourceCatalog[id].label,
                eligible_count: 0,
                explicit_count: 0,
                inherited_count: 0,
                module_enabled,
                unavailable: true,
              };
            }
          }),
        ),
      ]);
    const health = workerHealth(systemConfig.notificationWorker);
    return ApiSuccess({
      settings,
      last_dispatch_at: systemConfig.notificationLastDispatchAt,
      last_worker_at: health.at,
      worker_errors: health.issues,
      link_origin: !!appOrigin(
        systemConfig.notificationSettings?.appOrigin ?? undefined,
      ),
      encryption_ready: encryptionStatus.ready,
      encryption_key_source: encryptionStatus.source,
      channels: channels.map(toNotificationChannelDto),
      sources,
      ...deliveryOverview,
      recent_deliveries: recentDeliveries,
    });
  } catch (error) {
    console.error("GET /api/notifications/overview failed:", error);
    return ApiError("Failed to load notification overview", 500);
  }
}
