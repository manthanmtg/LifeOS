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

const crop = z.strictObject({
  cropId: z
    .string()
    .min(1)
    .max(100)
    .refine((id) => id.trim() === id),
});
const existing = crop.extend({ revision: z.string().min(1).max(128) });
const schemas = {
  GET: crop,
  POST: crop.extend({ includeNotes: z.boolean() }),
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
  const params = request.nextUrl.searchParams;
  const body =
    method === "GET"
      ? params.size === 1
        ? Object.fromEntries(params)
        : null
      : await request.json().catch(() => null);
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
export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
