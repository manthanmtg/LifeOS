import { NextResponse } from "next/server";
import {
  CLI_API_VERSION,
  assertCompatibleClient,
  cliResponseHeaders,
  isCliEnabled,
} from "@/lib/cli/dispatch";
import { verifyCliBearer } from "@/lib/cli/token";
import { CliApiError, CliErrors, cliErrorBody } from "@/lib/cli/errors";

/**
 * GET /api/cli/v1/session — authenticated credential session check.
 * Returns the API major version, the token's generation id, its human
 * name, mode and expiry. Used by `lifeos auth login` to validate before
 * saving and by `auth status` afterwards. Responses are always private
 * and no-store.
 */
export async function GET(request: Request) {
  const requestId = crypto.randomUUID();
  const headers = { ...cliResponseHeaders(), "X-Request-Id": requestId };
  const json = (payload: unknown, status: number) =>
    NextResponse.json(payload, { status, headers });

  if (!isCliEnabled()) {
    const failure = CliErrors.cliDisabled();
    return json(cliErrorBody(failure, requestId), failure.failure.status);
  }

  try {
    assertCompatibleClient(request);
  } catch (error) {
    const failure =
      error instanceof CliApiError
        ? error
        : CliErrors.incompatibleVersion(String(error));
    return json(cliErrorBody(failure, requestId), failure.failure.status);
  }

  // Session accepts only an explicit Authorization bearer PAT; a cookie
  // alone, a JWT in the bearer header or both credentials together fail.
  const header = request.headers.get("authorization");
  if (!header || !header.startsWith("Bearer ")) {
    const failure = CliErrors.invalidToken(
      "Missing personal access token. Run `lifeos auth login` or set LIFEOS_TOKEN.",
    );
    return json(cliErrorBody(failure, requestId), failure.failure.status);
  }
  const token = header.slice("Bearer ".length).trim();

  try {
    const verified = await verifyCliBearer(token);
    if (!verified) {
      const failure = CliErrors.invalidToken(
        "This personal access token is invalid, expired or revoked. Create a new one in Settings -> CLI Access.",
      );
      return json(cliErrorBody(failure, requestId), failure.failure.status);
    }

    return json(
      {
        success: true,
        data: {
          apiMajor: CLI_API_VERSION,
          generationId: verified.generationId,
          tokenName: verified.tokenName,
          mode: verified.mode,
          expiresAt: verified.expiresAt,
        },
        meta: { apiVersion: CLI_API_VERSION, requestId },
      },
      200,
    );
  } catch (error) {
    console.error(
      "CLI session failed:",
      error instanceof Error ? error.message : error,
    );
    const failure = CliErrors.serviceUnavailable(
      "Credential storage is temporarily unavailable.",
    );
    return json(cliErrorBody(failure, requestId), failure.failure.status);
  }
}
