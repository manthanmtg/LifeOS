import { siteIconUrl } from "@/lib/site-icon";
import { stripSharing } from "@/lib/crop-history-sharing/state";
import { z } from "zod";
import { getDb } from "@/lib/mongodb";
import { SystemConfig } from "@/lib/types";
import { ApiSuccess, ApiError, ApiValidationError } from "@/lib/api-response";
import { getTieredVisits } from "@/lib/metrics-cache";
import { SystemUpdateSchema } from "@/lib/schemas";

export async function GET() {
  try {
    const db = await getDb();
    const systemColl = db.collection<SystemConfig>("system");
    const result = await systemColl.findOne({ _id: "global" });

    if (!result) return ApiError("Not initialized", 404);

    const config = stripSharing(result);
    delete config.notificationEncryptionKey;
    config.tieredVisits = await getTieredVisits();
    if (config.site_icon) config.site_icon = siteIconUrl(config.site_icon);
    return ApiSuccess(config);
  } catch (err: unknown) {
    console.error("GET /api/system failed:", err);
    return ApiError("Internal engine error", 500);
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const parsed = SystemUpdateSchema.safeParse(body);

    if (!parsed.success) {
      return ApiValidationError(parsed.error.format());
    }

    // Define allowed base fields
    const baseFields = [
      "active_theme",
      "color_mode",
      "site_title",
      "site_icon",
      "bio",
      "moduleRegistry",
      "widgetRegistry",
      "moduleOrder",
      "orderingStrategy",
      "visitSortScope",
    ];

    // Echoing a read URL must never replace the embedded icon in backups.
    const keepIcon = parsed.data.site_icon?.startsWith("/api/site-icon?v=");
    const updateData: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(parsed.data)) {
      if (key === "site_icon" && keepIcon) continue;
      if (baseFields.includes(key)) {
        updateData[key] = value;
      } else if (
        key !== "notificationSettings" &&
        key.endsWith("Settings") &&
        !key.includes(".") &&
        !key.startsWith("$")
      ) {
        // Enforce that module-specific settings must be objects
        if (
          typeof value === "object" &&
          value !== null &&
          !Array.isArray(value)
        ) {
          updateData[key] = value;
        }
      }
    }

    if (Object.keys(updateData).length === 0) {
      if (keepIcon) return ApiSuccess({ success: true });
      return ApiError("No valid fields to update", 400);
    }

    const db = await getDb();
    const systemColl = db.collection<SystemConfig>("system");

    if ("cropHistorySettings" in updateData) {
      const parsedSettings = z
        .object({
          crops: z
            .array(
              z.object({
                id: z
                  .string()
                  .min(1)
                  .max(100)
                  .refine((id) => id.trim() === id),
              }),
            )
            .default([]),
        })
        .safeParse(updateData.cropHistorySettings);
      if (!parsedSettings.success) return ApiError("Invalid crop IDs.", 400);
      const ids = parsedSettings.data.crops.map((c) => c.id);
      if (new Set(ids).size !== ids.length)
        return ApiError("Crop IDs must be unique.", 400);
    }
    await systemColl.updateOne({ _id: "global" }, { $set: updateData });

    return ApiSuccess({
      success: true,
      ...(typeof updateData.site_icon === "string"
        ? { site_icon: siteIconUrl(updateData.site_icon) }
        : {}),
    });
  } catch (err: unknown) {
    console.error("PUT /api/system failed:", err);
    return ApiError("Failed to update system settings", 500);
  }
}
