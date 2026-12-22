import { getDb } from "@/lib/mongodb";
import { ApiError, ApiSuccess, ApiValidationError } from "@/lib/api-response";
import type { SystemConfig } from "@/lib/types";
import { requireNotificationAdmin } from "@/lib/notifications/api-auth";
import {
  NotificationSettingsSchema,
  NotificationSettingsUpdateSchema,
} from "@/lib/notifications/schemas";

export async function PUT(request: Request) {
  if (!(await requireNotificationAdmin())) {
    return ApiError("Unauthorized", 401);
  }

  try {
    const body = await request.json().catch(() => null);
    const parsed = NotificationSettingsUpdateSchema.safeParse(body);
    if (!parsed.success) return ApiValidationError(parsed.error.format());

    const db = await getDb();
    const systemCollection = db.collection<SystemConfig>("system");
    const { routes, ...fields } = parsed.data;
    const changes: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(fields))
      changes["notificationSettings." + key] = value;
    for (const [id, route] of Object.entries(routes ?? {}))
      changes["notificationSettings.routes." + id] = route;
    if (!Object.keys(changes).length)
      return ApiError("No changes supplied", 400);
    const saved = await systemCollection.findOneAndUpdate(
      { _id: "global" },
      { $set: changes },
      { returnDocument: "after" },
    );
    if (!saved) return ApiError("Workspace not initialized", 409);
    return ApiSuccess(
      NotificationSettingsSchema.parse(saved.notificationSettings),
    );
  } catch (error) {
    console.error("PUT /api/notifications/settings failed:", error);
    return ApiError("Failed to save notification settings", 500);
  }
}
