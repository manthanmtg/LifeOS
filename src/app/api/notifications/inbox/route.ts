import { z } from "zod";
import { getDb } from "@/lib/mongodb";
import { ApiError, ApiSuccess } from "@/lib/api-response";
import { requireNotificationAdmin } from "@/lib/notifications/api-auth";
import { actOnNotice, inboxPage } from "@/lib/notifications/inbox";
import { validateIanaTimezone } from "@/lib/notifications/time";
import { recordMutation } from "@/lib/metrics/server";

const actionSchema = z
  .strictObject({
    action: z.enum([
      "read",
      "unread",
      "dismiss",
      "snooze",
      "complete",
      "read_all",
    ]),
    id: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    zone: z.string().max(100).refine(validateIanaTimezone).default("UTC"),
  })
  .refine((v) => v.action === "read_all" || !!v.id);
export async function GET(request: Request) {
  if (!(await requireNotificationAdmin())) return ApiError("Unauthorized", 401);
  const query = new URL(request.url).searchParams;
  const cursor = query.get("cursor") ?? undefined;
  if (cursor && !/^.{24}\|[a-f0-9]{64}$/.test(cursor))
    return ApiError("Invalid cursor", 400);
  try {
    return ApiSuccess(
      await inboxPage(
        await getDb(),
        new Date(),
        query.get("view") ?? "all",
        cursor,
      ),
    );
  } catch {
    return ApiError("Could not load inbox", 500);
  }
}
export async function PATCH(request: Request) {
  if (!(await requireNotificationAdmin())) return ApiError("Unauthorized", 401);
  const parsed = actionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return ApiError("Invalid inbox action", 400);
  const { action, id, zone } = parsed.data;
  try {
    const changed = await actOnNotice(
      await getDb(),
      new Date(),
      action,
      id ?? "",
      zone,
    );
    if (!changed)
      return ApiError(
        "This alert is no longer active. Refresh the inbox.",
        409,
      );
    if (action === "complete") recordMutation("reminders", "complete");
    return ApiSuccess({ updated: true });
  } catch {
    return ApiError("Could not update notification", 500);
  }
}
