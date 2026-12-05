import { NextResponse } from "next/server";
import { isCliEnabled } from "@/lib/cli/dispatch";
import {
  createCliToken,
  listCliTokenMetadata,
  CliTokenError,
  type CliCredentialMetadata,
} from "@/lib/cli/token";
import {
  isAdminAuthCheck,
  noStoreJson,
  requireBrowserSession,
} from "@/lib/cli/admin-auth";
import { CliErrors, cliErrorBody, cliSuccessBody } from "@/lib/cli/errors";

/**
 * CLI token manager: `/api/admin/cli-token` (collection).
 *
 * GET lists every named token (metadata only). POST creates a new named
 * token and returns the one-time plaintext in the 201 response only —
 * never in logs or metadata. Cookie session only; the proxy requires a
 * real signed admin session and keeps the same-origin check for mutations.
 */

function cliDisabled(requestId: string) {
  return noStoreJson(
    cliErrorBody(CliErrors.cliDisabled(), requestId),
    404,
    requestId,
  );
}

/** GET — every token, active first. Metadata only. */
export async function GET(request: Request) {
  const auth = await requireBrowserSession(request);
  if (!isAdminAuthCheck(auth)) return auth;

  if (!isCliEnabled()) {
    return cliDisabled(auth.requestId);
  }

  try {
    const tokens = await listCliTokenMetadata();
    return noStoreJson(
      cliSuccessBody({ tokens }, auth.requestId) as unknown,
      200,
      auth.requestId,
    );
  } catch (error) {
    console.error(
      "CLI token listing failed:",
      error instanceof Error ? error.message : error,
    );
    return noStoreJson(
      cliErrorBody(
        CliErrors.serviceUnavailable("Credential storage is unavailable."),
        auth.requestId,
      ),
      503,
      auth.requestId,
    );
  }
}

/** POST — create a named token; the plaintext appears exactly once. */
export async function POST(request: Request) {
  const auth = await requireBrowserSession(request);
  if (!isAdminAuthCheck(auth)) return auth;

  if (!isCliEnabled()) {
    return cliDisabled(auth.requestId);
  }

  let body: { name?: unknown; mode?: unknown; lifetimeDays?: unknown };
  try {
    body = await request.json();
  } catch {
    return noStoreJson(
      cliErrorBody(
        CliErrors.invalidInput("Request body must be JSON."),
        auth.requestId,
      ),
      400,
      auth.requestId,
    );
  }

  const mode = body.mode;
  const lifetimeDays = body.lifetimeDays;
  if (mode !== "read" && mode !== "write") {
    return noStoreJson(
      cliErrorBody(
        CliErrors.invalidInput("mode must be 'read' or 'write'."),
        auth.requestId,
      ),
      400,
      auth.requestId,
    );
  }
  if (lifetimeDays !== 30 && lifetimeDays !== 90) {
    return noStoreJson(
      cliErrorBody(
        CliErrors.invalidInput("lifetimeDays must be 30 or 90."),
        auth.requestId,
      ),
      400,
      auth.requestId,
    );
  }
  if (typeof body.name !== "string") {
    return noStoreJson(
      cliErrorBody(CliErrors.invalidInput("name is required."), auth.requestId),
      400,
      auth.requestId,
    );
  }

  try {
    const issued = await createCliToken({
      name: body.name,
      mode,
      lifetimeDays,
    });
    return noStoreJson(
      cliSuccessBody(
        {
          metadata: issued.metadata as CliCredentialMetadata,
          // One-time plaintext token. Never retained server-side.
          token: issued.token,
        },
        auth.requestId,
      ) as unknown,
      201,
      auth.requestId,
    );
  } catch (error) {
    if (error instanceof CliTokenError) {
      return noStoreJson(
        cliErrorBody(
          CliErrors.conflict(error.message, {
            hint: error.conflict
              ? "Use a different name, or delete a token to make room."
              : "Fix the input and retry.",
          }),
          auth.requestId,
        ),
        error.conflict ? 409 : 400,
        auth.requestId,
      );
    }
    console.error(
      "CLI token creation failed:",
      error instanceof Error ? error.message : error,
    );
    return noStoreJson(
      cliErrorBody(
        CliErrors.serviceUnavailable("Credential storage is unavailable."),
        auth.requestId,
      ),
      503,
      auth.requestId,
    );
  }
}
