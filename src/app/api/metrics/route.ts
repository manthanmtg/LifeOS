import {
  interactionLabel,
  browserPath,
  referrerOrigin,
  METRIC_VERSION,
} from "@/lib/metrics/contract";
import { ObjectId } from "mongodb";
import { NextRequest } from "next/server";
import { getDb } from "@/lib/mongodb";
import { ApiSuccess, ApiError, ApiValidationError } from "@/lib/api-response";
import { createHash } from "crypto";
import { MetricEventSchema } from "@/lib/schemas";
import { cookies } from "next/headers";
import { verifyToken } from "@/lib/auth";

const pageSize = 5000;
const isoDate = (value: string | null): value is string =>
  !!value &&
  Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString() === value;

// The dashboard fixes both boundaries once, including its comparison period.
// Timestamp alone isn't a cursor. Multiple operations can share a millisecond.
async function reportPage(params: URLSearchParams) {
  const from = params.get("from");
  const until = params.get("until");
  if (
    !isoDate(from) ||
    !isoDate(until) ||
    from >= until ||
    Date.parse(until) - Date.parse(from) > 181 * 86400000
  )
    return ApiError("Invalid analytics range", 400);
  const before = params.get("before");
  const id = params.get("id");
  if (
    before !== null &&
    (!isoDate(before) ||
      before < from ||
      before > until ||
      !id ||
      !ObjectId.isValid(id))
  )
    return ApiError("Invalid analytics cursor", 400);
  const db = await getDb();
  const rows = await db
    .collection("metrics")
    .find(
      {
        timestamp: { $gte: from, $lte: until },
        ...(before && id
          ? {
              $or: [
                { timestamp: { $lt: before } },
                { timestamp: before, _id: { $lt: new ObjectId(id) } },
              ],
            }
          : {}),
      },
      {
        projection: {
          timestamp: 1,
          module: 1,
          action: 1,
          source: 1,
          device_type: 1,
          session_id: 1,
          path: 1,
          is_admin: 1,
          value: 1,
          referrer: 1,
          "metadata.resource": 1,
          "metadata.action": 1,
          "metadata.mode": 1,
          "metadata.duration_ms": 1,
          "metadata.status": 1,
          "metadata.error_code": 1,
        },
      },
    )
    .sort({ timestamp: -1, _id: -1 })
    .limit(pageSize + 1)
    .toArray();
  const more = rows.length > pageSize;
  if (more) rows.pop();
  const response = ApiSuccess(rows);
  if (more) response.headers.set("X-Metrics-More", "1");
  return response;
}

export async function GET(req: NextRequest) {
  const rawDays = parseInt(req.nextUrl.searchParams.get("days") || "30");
  const days = Math.min(Math.max(isNaN(rawDays) ? 30 : rawDays, 1), 365);
  const since = new Date(Date.now() - days * 86400000).toISOString();

  try {
    if (req.nextUrl.searchParams.has("from"))
      return await reportPage(req.nextUrl.searchParams);
    const db = await getDb();
    const metrics = await db
      .collection("metrics")
      .find({ timestamp: { $gte: since } })
      .sort({ timestamp: -1 })
      .limit(10000)
      .toArray();
    return ApiSuccess(metrics);
  } catch (err: unknown) {
    console.error("GET /api/metrics failed:", err);
    if (req.nextUrl.searchParams.has("from"))
      return ApiError("Analytics is temporarily unavailable.", 503);
    return ApiSuccess([]); // Preserve the legacy raw endpoint.
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = MetricEventSchema.safeParse(body);

    if (!parsed.success) {
      return ApiValidationError(parsed.error.format());
    }

    const path = browserPath(parsed.data.path);
    if (!path || parsed.data.action.startsWith("cli_"))
      return ApiError("Unsupported browser event", 400);
    const db = await getDb();

    const ip = req.headers.get("x-forwarded-for") || "unknown";
    const ua = req.headers.get("user-agent") || "unknown";
    const sessionHash = createHash("sha256")
      .update(`${ip}-${ua}-${new Date().toISOString().slice(0, 10)}`)
      .digest("hex")
      .slice(0, 12);

    // Verify admin status to prevent spoofing of the is_admin flag
    const cookieStore = await cookies();
    const token = cookieStore.get("lifeos_token")?.value;
    const isActuallyAdmin = token ? !!(await verifyToken(token)) : false;

    const event = {
      ...parsed.data,
      schema_version: METRIC_VERSION,
      source: "browser",
      path,
      module:
        parsed.data.module === "emi_tracker"
          ? "emi-tracker"
          : parsed.data.module,
      // Only a fixed interaction label and elapsed time belong in browser telemetry.
      label: interactionLabel(parsed.data),
      metadata: {},
      value:
        parsed.data.action === "session_end" && (parsed.data.value ?? 0) > 0
          ? parsed.data.value
          : null,
      referrer: referrerOrigin(parsed.data.referrer),
      is_admin: isActuallyAdmin,
      session_id: sessionHash,
      timestamp: new Date().toISOString(),
    };

    await db.collection("metrics").insertOne(event);
    return ApiSuccess({ success: true });
  } catch (err: unknown) {
    console.error("POST /api/metrics failed:", err);
    return ApiError("Failed to record metric", 500);
  }
}
