import { isCliEnabled } from "@/lib/cli/dispatch";
import {
  denyDeviceLogin,
  DeviceLoginError,
  type DeviceLoginMetadata,
} from "@/lib/cli/device";
import {
  isAdminAuthCheck,
  noStoreJson,
  requireBrowserSession,
} from "@/lib/cli/admin-auth";
import { CliErrors, cliErrorBody, cliSuccessBody } from "@/lib/cli/errors";

/**
 * POST /api/admin/cli-device/deny — reject a pending device login; the
 * CLI's next poll sees `denied` and exits with a clear message.
 */

export async function POST(request: Request) {
  const auth = await requireBrowserSession(request);
  if (!isAdminAuthCheck(auth)) return auth;

  if (!isCliEnabled()) {
    return noStoreJson(
      cliErrorBody(CliErrors.cliDisabled(), auth.requestId),
      404,
      auth.requestId,
    );
  }

  let body: { userCode?: unknown };
  try {
    body = (await request.json()) as typeof body;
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
  if (typeof body.userCode !== "string" || body.userCode.length === 0) {
    return noStoreJson(
      cliErrorBody(
        CliErrors.invalidInput("userCode is required."),
        auth.requestId,
      ),
      400,
      auth.requestId,
    );
  }

  try {
    const metadata: DeviceLoginMetadata = await denyDeviceLogin(body.userCode);
    return noStoreJson(
      cliSuccessBody(metadata, auth.requestId) as unknown,
      200,
      auth.requestId,
    );
  } catch (error) {
    if (error instanceof DeviceLoginError) {
      return noStoreJson(
        cliErrorBody(
          CliErrors.conflict(error.message, {
            hint: "Check the code and retry.",
          }),
          auth.requestId,
        ),
        error.notFound ? 404 : error.conflict ? 409 : 400,
        auth.requestId,
      );
    }
    console.error(
      "CLI device denial failed:",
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
