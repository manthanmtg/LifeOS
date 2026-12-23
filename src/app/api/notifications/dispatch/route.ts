import { workerHealth } from "@/lib/notifications/worker";
import { getDb } from "@/lib/mongodb";
import type { SystemConfig } from "@/lib/types";
import { ApiError, ApiSuccess } from "@/lib/api-response";
import { requireNotificationAdmin } from "@/lib/notifications/api-auth";
import { runNotificationDispatch } from "@/lib/notifications/dispatcher";

export async function POST() {
  if (!(await requireNotificationAdmin())) return ApiError("Unauthorized", 401);

  try {
    const summary = await runNotificationDispatch({ batchSize: 10 });
    return ApiSuccess(summary);
  } catch (error) {
    console.error("POST /api/notifications/dispatch failed:", error);
    return ApiError("Failed to run notification dispatch", 500);
  }
}

export async function GET() {
  if (!(await requireNotificationAdmin())) return ApiError("Unauthorized", 401);
  try {
    const db = await getDb();
    const workspace = await db
      .collection<SystemConfig>("system")
      .findOne({ _id: "global" }, { projection: { notificationWorker: 1 } });
    return ApiSuccess(workerHealth(workspace?.notificationWorker));
  } catch {
    return ApiError("Failed to load background status", 500);
  }
}
