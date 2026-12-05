import { rotateCliToken, type IssuedCliToken } from "@/lib/cli/token";
import {
  noStoreJson,
} from "@/lib/cli/admin-auth";
import { cliSuccessBody } from "@/lib/cli/errors";
import {
  requireTokenContext,
  tokenErrorResponse,
  type TokenRouteContext,
} from "../shared";

/**
 * POST /api/admin/cli-token/[tokenId]/rotate — new secret, same name and
 * mode, fresh expiry. The one-time plaintext appears only in this response.
 */
export async function POST(request: Request, context: TokenRouteContext) {
  const ctx = await requireTokenContext(request, context);
  if (!ctx.ok) return ctx.response;

  let body: { lifetimeDays?: unknown } = {};
  try {
    body = (await request.json()) as { lifetimeDays?: unknown };
  } catch {
    body = {};
  }
  const lifetimeDays = body.lifetimeDays === 30 ? 30 : 90;

  try {
    const issued: IssuedCliToken = await rotateCliToken({
      tokenId: ctx.tokenId,
      lifetimeDays,
    });
    return noStoreJson(
      cliSuccessBody(
        {
          metadata: issued.metadata,
          // One-time plaintext token. Never retained server-side.
          token: issued.token,
        },
        ctx.requestId,
      ) as unknown,
      201,
      ctx.requestId,
    );
  } catch (error) {
    return tokenErrorResponse(error, ctx.requestId);
  }
}
