import { NextResponse } from "next/server";
import { isCliEnabled, cliResponseHeaders } from "@/lib/cli/dispatch";
import { CliErrors, cliErrorBody, cliSuccessBody } from "@/lib/cli/errors";
import { getCliReleaseInfo } from "@/lib/cli/release";

/**
 * GET /api/cli/install-info — machine-readable install metadata.
 *
 * No authentication: the command runs before a token exists, and the
 * response contains only public release URLs and the client version. Used
 * by the Settings -> CLI panel and by scripted setups:
 *
 *   curl -fsSL https://lifeos.example/api/cli/install-info
 */
export async function GET() {
  const requestId = crypto.randomUUID();
  const headers = { ...cliResponseHeaders(), "X-Request-Id": requestId };
  const json = (payload: unknown, status: number) =>
    NextResponse.json(payload, { status, headers });

  if (!isCliEnabled()) {
    const failure = CliErrors.cliDisabled();
    return json(cliErrorBody(failure, requestId), failure.failure.status);
  }

  return json(
    cliSuccessBody(getCliReleaseInfo(), requestId) as unknown,
    200,
  );
}
