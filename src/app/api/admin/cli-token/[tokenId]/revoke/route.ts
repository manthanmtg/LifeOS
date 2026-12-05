import { revokeCliToken } from "@/lib/cli/token";
import {
  requireTokenContext,
  tokenErrorResponse,
  tokenSuccess,
  type TokenRouteContext,
} from "../shared";

/**
 * POST /api/admin/cli-token/[tokenId]/revoke — kill the token, keep the
 * row for audit. Idempotent for already-revoked tokens.
 */
export async function POST(request: Request, context: TokenRouteContext) {
  const ctx = await requireTokenContext(request, context);
  if (!ctx.ok) return ctx.response;

  try {
    const metadata = await revokeCliToken(ctx.tokenId);
    return tokenSuccess(metadata, ctx.requestId);
  } catch (error) {
    return tokenErrorResponse(error, ctx.requestId);
  }
}
