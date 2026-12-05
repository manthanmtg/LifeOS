import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { isCliEnabled, cliResponseHeaders } from "@/lib/cli/dispatch";
import {
  getCliTokenMetadata,
  issueCliToken,
  revokeCliToken,
  CliTokenError,
  type CliCredentialMetadata,
} from "@/lib/cli/token";
import { verifyToken } from "@/lib/auth";
import { CliErrors, cliErrorBody, cliSuccessBody } from "@/lib/cli/errors";

/**
 * CLI credential management: `/api/admin/cli-token` (exact path).
 *
 * Cookie session only — a bearer PAT here fails. The proxy requires a real
 * signed admin session before dev bypass and keeps the same-origin check for
 * mutations; this handler repeats the session role check. Responses are
 * always private and no-store, and the one-time plaintext token appears only
 * in the 201 issuance response, never in logs or metadata.
 */

interface AuthCheck {
  ok: boolean;
  requestId: string;
}

function isAuthCheck(value: AuthCheck | NextResponse): value is AuthCheck {
  return "ok" in value;
}

async function requireBrowserSession(
  request: Request,
): Promise<AuthCheck | NextResponse> {
  const requestId = crypto.randomUUID();
  const headers = { ...cliResponseHeaders(), "X-Request-Id": requestId };

  // A PAT must never be accepted on the management boundary.
  const authorization = request.headers.get("authorization");
  if (authorization) {
    return NextResponse.json(
      cliErrorBody(
        CliErrors.invalidToken(
          "Management uses the browser session; bearer tokens are not accepted here.",
        ),
        requestId,
      ),
      { status: 401, headers },
    );
  }

  const cookieStore = await cookies();
  const token = cookieStore.get("lifeos_token")?.value;
  const payload = token ? await verifyToken(token) : null;
  if (!payload || payload.sub !== "admin") {
    return NextResponse.json(
      cliErrorBody(
        CliErrors.invalidToken("An administrator session is required."),
        requestId,
      ),
      { status: 401, headers },
    );
  }
  return { ok: true, requestId };
}

function noStoreJson(payload: unknown, status: number, requestId: string) {
  return NextResponse.json(payload, {
    status,
    headers: { ...cliResponseHeaders(), "X-Request-Id": requestId },
  });
}

/** GET — metadata only (state, generation, mode, timestamps). */
export async function GET(request: Request) {
  const auth = await requireBrowserSession(request);
  if (!isAuthCheck(auth)) return auth;

  if (!isCliEnabled()) {
    return noStoreJson(
      cliErrorBody(CliErrors.cliDisabled(), auth.requestId),
      404,
      auth.requestId,
    );
  }

  try {
    const metadata = await getCliTokenMetadata();
    return noStoreJson(
      cliSuccessBody(metadata, auth.requestId) as unknown,
      200,
      auth.requestId,
    );
  } catch (error) {
    console.error(
      "CLI token metadata failed:",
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

/** POST — first issuance (expectedGeneration null) or generation-matched rotation. */
export async function POST(request: Request) {
  const auth = await requireBrowserSession(request);
  if (!isAuthCheck(auth)) return auth;

  if (!isCliEnabled()) {
    return noStoreJson(
      cliErrorBody(CliErrors.cliDisabled(), auth.requestId),
      404,
      auth.requestId,
    );
  }

  let body: {
    mode?: unknown;
    lifetimeDays?: unknown;
    expectedGeneration?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return noStoreJson(
      cliErrorBody(CliErrors.invalidInput("Request body must be JSON."), auth.requestId),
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
  const expectedGeneration =
    body.expectedGeneration === null ? null : body.expectedGeneration;
  if (
    expectedGeneration !== null &&
    (typeof expectedGeneration !== "string" || expectedGeneration.length === 0)
  ) {
    return noStoreJson(
      cliErrorBody(
        CliErrors.invalidInput(
          "expectedGeneration must be null or the last observed generation ID.",
        ),
        auth.requestId,
      ),
      400,
      auth.requestId,
    );
  }

  try {
    const issued = await issueCliToken({
      mode,
      lifetimeDays,
      expectedGeneration,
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
            hint: "Reload the credential state and retry with the current generation.",
          }),
          auth.requestId,
        ),
        409,
        auth.requestId,
      );
    }
    console.error(
      "CLI token issuance failed:",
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

/** DELETE — generation-matched revocation (tombstone retained). */
export async function DELETE(request: Request) {
  const auth = await requireBrowserSession(request);
  if (!isAuthCheck(auth)) return auth;

  if (!isCliEnabled()) {
    return noStoreJson(
      cliErrorBody(CliErrors.cliDisabled(), auth.requestId),
      404,
      auth.requestId,
    );
  }

  let body: { expectedGeneration?: unknown };
  try {
    body = await request.json();
  } catch {
    return noStoreJson(
      cliErrorBody(CliErrors.invalidInput("Request body must be JSON."), auth.requestId),
      400,
      auth.requestId,
    );
  }
  if (typeof body.expectedGeneration !== "string" || body.expectedGeneration.length === 0) {
    return noStoreJson(
      cliErrorBody(
        CliErrors.invalidInput("expectedGeneration is required."),
        auth.requestId,
      ),
      400,
      auth.requestId,
    );
  }

  try {
    const metadata = await revokeCliToken(body.expectedGeneration);
    return noStoreJson(
      cliSuccessBody(metadata, auth.requestId) as unknown,
      200,
      auth.requestId,
    );
  } catch (error) {
    if (error instanceof CliTokenError) {
      return noStoreJson(
        cliErrorBody(
          CliErrors.conflict(error.message, {
            hint: "Reload the credential state and retry with the current generation.",
          }),
          auth.requestId,
        ),
        409,
        auth.requestId,
      );
    }
    console.error(
      "CLI token revocation failed:",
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
