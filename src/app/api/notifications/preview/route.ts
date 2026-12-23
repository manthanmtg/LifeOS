import { isNotificationEncryptionReady } from "@/lib/notifications/crypto";
import { getDb } from "@/lib/mongodb";
import type { SystemConfig } from "@/lib/types";
import { ApiError, ApiSuccess } from "@/lib/api-response";
import { requireNotificationAdmin } from "@/lib/notifications/api-auth";
import { NotificationSettingsSchema } from "@/lib/notifications/schemas";
import {
  listEnabledNotificationChannels,
  previewDeliveries,
} from "@/lib/notifications/repositories";
import { collectPlan } from "@/lib/notifications/routing";
import { notificationSources } from "@/lib/notifications/sources/registry";

export async function GET() {
  if (!(await requireNotificationAdmin())) return ApiError("Unauthorized", 401);
  try {
    const db = await getDb();
    const systemConfig = await db
      .collection<SystemConfig>("system")
      .findOne({ _id: "global" });
    if (!systemConfig) return ApiError("Workspace not initialized", 409);
    const settings = NotificationSettingsSchema.parse(
      systemConfig.notificationSettings ?? {},
    );
    const now = new Date();
    const plan = await collectPlan(
      { db, systemConfig, settings, now },
      notificationSources,
      isNotificationEncryptionReady(systemConfig)
        ? await listEnabledNotificationChannels(db)
        : [],
    );
    return ApiSuccess(await previewDeliveries(db, plan, now));
  } catch {
    return ApiError("Failed to preview reminders", 500);
  }
}
