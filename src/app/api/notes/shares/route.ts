import { withModuleAnalytics } from "@/lib/metrics/server";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { verifyToken } from "@/lib/auth";
import { ApiError, ApiSuccess } from "@/lib/api-response";
import { contentIdValid } from "@/lib/cli/version";
import { getDb } from "@/lib/mongodb";
import { manageShare } from "@/modules/notes/sharing";

async function respond(request: NextRequest) {
  const cookie = request.cookies.get("lifeos_token")?.value;
  if (!cookie || (await verifyToken(cookie))?.sub !== "admin")
    return ApiError("Unauthorized", 401);
  const id = request.nextUrl.searchParams.get("id");
  if (!contentIdValid(id)) return ApiError("Invalid note.", 400);
  const method = request.method;
  const body = method === "GET" ? {} : await request.json().catch(() => null);
  const parsed = z
    .discriminatedUnion("method", [
      z.object({ method: z.literal("GET"), body: z.strictObject({}) }),
      z.object({
        method: z.literal("POST"),
        body: z.strictObject({ expiresAt: z.iso.datetime() }),
      }),
      z.object({
        method: z.literal("DELETE"),
        body: z.strictObject({ revision: z.uuid() }),
      }),
    ])
    .safeParse({ method, body });
  if (!parsed.success) return ApiError("Invalid sharing request.", 400);
  const input = parsed.data;
  const result = await manageShare(
    await getDb(),
    id,
    input.method === "GET"
      ? { method: "GET" }
      : input.method === "DELETE"
        ? { method: "DELETE", revision: input.body.revision }
        : {
            method: "POST",
            version: request.headers.get("if-match"),
            expiresAt: new Date(input.body.expiresAt).toISOString(),
          },
  );
  return result.error
    ? ApiError(result.error, result.status)
    : ApiSuccess(result.data, result.status);
}
async function handle(request: NextRequest) {
  const response = await respond(request).catch(() =>
    ApiError("Sharing is temporarily unavailable.", 503),
  );
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export { handle as GET };

export const POST = withModuleAnalytics("notes", "create_share", handle);

export const DELETE = withModuleAnalytics("notes", "delete_share", handle);
