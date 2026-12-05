import { NextResponse } from "next/server";
import { isCliEnabled } from "@/lib/cli/dispatch";
import { CliTokenError, type CliCredentialMetadata } from "@/lib/cli/token";
import {
  isAdminAuthCheck,
  noStoreJson,
  requireBrowserSession,
} from "@/lib/cli/admin-auth";
import { CliErrors, cliErrorBody, cliSuccessBody } from "@/lib/cli/errors";

/** Shared per-token plumbing: validate the dynamic segment and the CLI flag. */

export interface TokenRouteContext {
  params: Promise<{ tokenId: string }>;
}

export type TokenContext =
  | { ok: true; requestId: string; tokenId: string }
  | { ok: false; response: NextResponse };

export async function requireTokenContext(
  request: Request,
  context: TokenRouteContext,
): Promise<TokenContext> {
  const auth = await requireBrowserSession(request);
  if (!isAdminAuthCheck(auth)) return { ok: false, response: auth };

  if (!isCliEnabled()) {
    return {
      ok: false,
      response: noStoreJson(
        cliErrorBody(CliErrors.cliDisabled(), auth.requestId),
        404,
        auth.requestId,
      ),
    };
  }

  const { tokenId } = await context.params;
  if (typeof tokenId !== "string" || tokenId.length === 0) {
    return {
      ok: false,
      response: noStoreJson(
        cliErrorBody(
          CliErrors.invalidInput("tokenId is required."),
          auth.requestId,
        ),
        400,
        auth.requestId,
      ),
    };
  }
  return { ok: true, requestId: auth.requestId, tokenId };
}

export function tokenErrorResponse(
  error: unknown,
  requestId: string,
): NextResponse {
  if (error instanceof CliTokenError) {
    if (error.notFound) {
      return noStoreJson(
        cliErrorBody(CliErrors.recordNotFound(error.message), requestId),
        404,
        requestId,
      );
    }
    return noStoreJson(
      cliErrorBody(
        CliErrors.conflict(error.message, {
          hint: "Reload the token list and retry.",
        }),
        requestId,
      ),
      error.conflict ? 409 : 400,
      requestId,
    );
  }
  console.error(
    "CLI token operation failed:",
    error instanceof Error ? error.message : error,
  );
  return noStoreJson(
    cliErrorBody(
      CliErrors.serviceUnavailable("Credential storage is unavailable."),
      requestId,
    ),
    503,
    requestId,
  );
}

export function tokenSuccess(
  metadata: CliCredentialMetadata,
  requestId: string,
  status = 200,
) {
  return noStoreJson(
    cliSuccessBody(metadata, requestId) as unknown,
    status,
    requestId,
  );
}
