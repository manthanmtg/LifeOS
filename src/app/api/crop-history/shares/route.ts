import { withModuleAnalytics } from "@/lib/metrics/server";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { ApiError, ApiSuccess } from "@/lib/api-response";
import { verifyToken } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";
import {
  manage,
  ShareError,
  sharingEnabled,
} from "@/lib/crop-history-sharing/state";

const scope = z.strictObject({});
const existing = scope.extend({ revision: z.string().min(1).max(128) });
const schemas = {
  GET: scope,
  POST: scope.extend({ includeNotes: z.boolean() }),
  PATCH: existing
    .extend({
      includeNotes: z.boolean().optional(),
      paused: z.boolean().optional(),
    })
    .refine((v) => v.includeNotes !== undefined || v.paused !== undefined),
  DELETE: existing,
};
async function respond(request: NextRequest) {
  const token = request.cookies.get("lifeos_token")?.value;
  if (!token || (await verifyToken(token))?.sub !== "admin")
    return ApiError("Unauthorized", 401);
  if (!sharingEnabled()) return ApiError("Sharing is unavailable.", 503);
  const method = request.method as keyof typeof schemas;
  if (request.nextUrl.searchParams.size)
    return ApiError("Invalid sharing request.", 400);
  const body = method === "GET" ? {} : await request.json().catch(() => null);
  const parsed = schemas[method].safeParse(body);
  if (!parsed.success) return ApiError("Invalid sharing request.", 400);
  return ApiSuccess({
    share: await manage(await getDb(), method, parsed.data),
  });
}
async function handle(request: NextRequest) {
  const response = await respond(request).catch((error) =>
    error instanceof ShareError
      ? ApiError(error.message, error.status)
      : ApiError("Sharing is temporarily unavailable.", 503),
  );
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export { handle as GET };

export const POST = withModuleAnalytics("crop-history", "create_share", handle);

export const PATCH = withModuleAnalytics(
  "crop-history",
  "update_share",
  handle,
);

export const DELETE = withModuleAnalytics(
  "crop-history",
  "delete_share",
  handle,
);
