import { NextResponse } from "next/server";
import { isCliEnabled, cliResponseHeaders } from "@/lib/cli/dispatch";
import { CliErrors, cliErrorBody, cliSuccessBody } from "@/lib/cli/errors";
import { getCliReleaseInfo, requestOrigin } from "@/lib/cli/release";

/**
 * GET /api/cli/install-info — machine-readable install metadata.
 *
 * No authentication: the command runs before a token exists, and the
 * response contains only artifact paths, checksums and the client version.
 * URLs are built from the request origin (forwarding headers honored) so
 * the returned commands install from *this* server.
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

  const origin = requestOrigin(request.url, request.headers);
  const info = await getCliReleaseInfo(origin);
  return json(cliSuccessBody(info, requestId) as unknown, 200);
}
