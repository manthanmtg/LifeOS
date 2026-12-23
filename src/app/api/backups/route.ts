import { after } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/mongodb";
import { ApiError, ApiSuccess } from "@/lib/api-response";
import { requireNotificationAdmin } from "@/lib/notifications/api-auth";
import { scheduleSchema } from "@/lib/backups/schedule";
import {
  BackupError,
  overview,
  saveSchedule,
  runBackup,
  reserveManualBackup,
} from "@/lib/backups/service";

const revision = z.union([z.uuid(), z.literal("")]);
const settings = z.strictObject({ schedule: scheduleSchema, revision });
const action = z.union([
  z.strictObject({ action: z.literal("due") }),
  z.strictObject({ action: z.literal("manual"), revision: z.uuid() }),
]);

async function handle(request?: Request) {
  if (!(await requireNotificationAdmin())) return ApiError("Unauthorized", 401);
  try {
    const db = await getDb();
    if (request) {
      const body = await request.json().catch(() => null);
      if (request.method === "PUT") {
        const parsed = settings.safeParse(body);
        if (!parsed.success)
          return ApiError("Check the schedule, time and timezone.", 400);
        await saveSchedule(db, parsed.data.schedule, parsed.data.revision);
      } else {
        const parsed = action.safeParse(body);
        if (!parsed.success) return ApiError("Invalid backup request.", 400);
        if (parsed.data.action === "due")
          return ApiSuccess({ run: await runBackup(db) });
        // Claim before responding so concurrent clicks cannot queue duplicate uploads.
        const send = await reserveManualBackup(db, parsed.data.revision);
        after(async () => {
          try {
            await send();
          } catch {
            console.error(
              "[Backups] Could not persist the manual backup result. Check Telegram and delivery history.",
            );
          }
        });
        return ApiSuccess(await overview(db), 202);
      }
    }
    return ApiSuccess(await overview(db));
  } catch (error) {
    if (error instanceof BackupError) return ApiError(error.message, 409);
    return ApiError(
      "Backup service unavailable. Check history before retrying.",
      500,
    );
  }
}
export function GET() {
  return handle();
}
export function PUT(request: Request) {
  return handle(request);
}
export function POST(request: Request) {
  return handle(request);
}
