import {
  deleteCliToken,
  getCliTokenMetadataById,
  CliTokenError,
} from "@/lib/cli/token";
import {
  requireTokenContext,
  tokenErrorResponse,
  tokenSuccess,
  type TokenRouteContext,
} from "./shared";

/**
 * /api/admin/cli-token/[tokenId]
 *
 * GET — single token metadata. DELETE — remove the row entirely; refused
 * while the token is still active (revoke first).
 */
export async function GET(request: Request, context: TokenRouteContext) {
  const ctx = await requireTokenContext(request, context);
  if (!ctx.ok) return ctx.response;

  try {
    const metadata = await getCliTokenMetadataById(ctx.tokenId);
    if (!metadata) {
      return tokenErrorResponse(
        new CliTokenError("Unknown token.", { notFound: true }),
        ctx.requestId,
      );
    }
    return tokenSuccess(metadata, ctx.requestId);
  } catch (error) {
    return tokenErrorResponse(error, ctx.requestId);
  }
}

export async function DELETE(request: Request, context: TokenRouteContext) {
  const ctx = await requireTokenContext(request, context);
  if (!ctx.ok) return ctx.response;

  try {
    await deleteCliToken(ctx.tokenId);
    return tokenSuccess(
      {
        tokenId: ctx.tokenId,
        name: null,
        state: "absent",
        generationId: null,
        mode: null,
        createdAt: null,
        expiresAt: null,
        revokedAt: null,
        lastUsedAt: null,
      },
      ctx.requestId,
    );
  } catch (error) {
    return tokenErrorResponse(error, ctx.requestId);
  }
}
