import { isCliEnabled } from "@/lib/cli/dispatch";
import {
  approveDeviceLogin,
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
 * POST /api/admin/cli-device/approve — approve a pending device login and
 * mint its named token. Cookie session only; CSRF handled by the proxy.
 */

function cliDisabled(requestId: string) {
  return noStoreJson(
    cliErrorBody(CliErrors.cliDisabled(), requestId),
    404,
    requestId,
  );
}

export async function POST(request: Request) {
  const auth = await requireBrowserSession(request);
  if (!isAdminAuthCheck(auth)) return auth;

  if (!isCliEnabled()) {
    return cliDisabled(auth.requestId);
  }

  let body: {
    userCode?: unknown;
    name?: unknown;
    mode?: unknown;
    lifetimeDays?: unknown;
  };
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
  if (body.mode !== "read" && body.mode !== "write") {
    return noStoreJson(
      cliErrorBody(
        CliErrors.invalidInput("mode must be 'read' or 'write'."),
        auth.requestId,
      ),
      400,
      auth.requestId,
    );
  }
  if (body.lifetimeDays !== 30 && body.lifetimeDays !== 90) {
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
    const metadata: DeviceLoginMetadata = await approveDeviceLogin({
      userCode: body.userCode,
      name: body.name,
      mode: body.mode,
      lifetimeDays: body.lifetimeDays,
    });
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
            hint: "Check the code and the token list, then retry.",
          }),
          auth.requestId,
        ),
        error.notFound ? 404 : error.conflict ? 409 : 400,
        auth.requestId,
      );
    }
    console.error(
      "CLI device approval failed:",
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
