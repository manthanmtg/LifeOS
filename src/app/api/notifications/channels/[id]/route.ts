import { NotificationError } from "@/lib/notifications/errors";
import { ApiError, ApiSuccess, ApiValidationError } from "@/lib/api-response";
import { getDb } from "@/lib/mongodb";
import type { SystemConfig } from "@/lib/types";
import { requireNotificationAdmin } from "@/lib/notifications/api-auth";
import { runtimeConfig, testChannel } from "@/lib/notifications/channel-config";
import {
  decryptCredential,
  encryptCredential,
  isNotificationEncryptionReady,
} from "@/lib/notifications/crypto";
import { channelUpdateSchema } from "@/lib/notifications/schemas";
import {
  deleteNotificationChannel,
  getNotificationChannelById,
  toNotificationChannelDto,
  updateNotificationChannel,
} from "@/lib/notifications/repositories";

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await requireNotificationAdmin())) return ApiError("Unauthorized", 401);

  try {
    const id = (await params).id;
    const body = await request.json().catch(() => ({}));
    const db = await getDb();
    const existing = await getNotificationChannelById(db, id);
    if (!existing) return ApiError("Notification channel not found", 404);
    const parsed = channelUpdateSchema(existing.adapter_type).safeParse(body);
    if (!parsed.success) return ApiValidationError(parsed.error.format());

    const now = new Date().toISOString();
    const updates: Parameters<typeof updateNotificationChannel>[2] = {
      updated_at: now,
    };
    if (parsed.data.name !== undefined) updates.name = parsed.data.name;
    if (parsed.data.enabled !== undefined)
      updates.enabled = parsed.data.enabled;

    const data = parsed.data;
    const secret =
      "webhook_url" in data
        ? data.webhook_url
        : "bot_token" in data
          ? data.bot_token
          : undefined;
    const newChat = "chat_id" in data ? data.chat_id : undefined;
    if (secret || newChat) {
      const systemConfig = await db
        .collection<SystemConfig>("system")
        .findOne({ _id: "global" });
      if (!isNotificationEncryptionReady(systemConfig))
        return ApiError("Set up encryption first", 503);
      const chatId =
        newChat ??
        ("chat_id" in existing.config ? existing.config.chat_id : undefined);
      const value =
        secret ?? decryptCredential(existing.credentials, systemConfig);
      updates.config = await testChannel(
        existing.adapter_type,
        runtimeConfig(existing.adapter_type, value, chatId),
      );
      updates.last_tested_at = now;
      updates.last_test_status = "success";
      updates.last_error = undefined;
      if (secret) updates.credentials = encryptCredential(secret, systemConfig);
    }

    const updated = await updateNotificationChannel(db, id, updates);
    if (!updated) return ApiError("Notification channel not found", 404);
    return ApiSuccess(toNotificationChannelDto(updated));
  } catch (error) {
    if (error instanceof NotificationError) return ApiError(error.message, 400);
    console.error("PUT /api/notifications/channels/[id] failed:", error);
    return ApiError("Failed to update notification channel", 500);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await requireNotificationAdmin())) return ApiError("Unauthorized", 401);

  try {
    const deleted = await deleteNotificationChannel(
      await getDb(),
      (await params).id,
    );
    if (!deleted) return ApiError("Notification channel not found", 404);
    return ApiSuccess({ success: true });
  } catch (error) {
    console.error("DELETE /api/notifications/channels/[id] failed:", error);
    return ApiError("Failed to delete notification channel", 500);
  }
}
