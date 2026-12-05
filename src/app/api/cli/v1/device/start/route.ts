import { NextResponse } from "next/server";
import {
  CLI_API_VERSION,
  assertCompatibleClient,
  cliResponseHeaders,
  isCliEnabled,
} from "@/lib/cli/dispatch";
import { startDeviceLogin, DeviceLoginError } from "@/lib/cli/device";
import {
  CliApiError,
  CliErrors,
  cliErrorBody,
  cliSuccessBody,
} from "@/lib/cli/errors";
import { secretBoxReady } from "@/lib/secret-box";

/**
 * POST /api/cli/v1/device/start — register a device login.
 *
 * Public (pre-auth by design: the CLI has no credential yet). Authorized
 * by the private high-entropy deviceCode, which is stored only as a
 * digest. Requires the secret-box encryption key to be configured, since
 * the minted token must rest encrypted between approval and pickup.
 */
export async function POST(request: Request) {
  const requestId = crypto.randomUUID();
  const headers = { ...cliResponseHeaders(), "X-Request-Id": requestId };
  const json = (payload: unknown, status: number) =>
    NextResponse.json(payload, { status, headers });

  if (!isCliEnabled()) {
    const failure = CliErrors.cliDisabled();
    return json(cliErrorBody(failure, requestId), failure.failure.status);
  }
  if (!secretBoxReady()) {
    const failure = CliErrors.serviceUnavailable(
      "Device approval is not configured on this server: no encryption key (LIFEOS_SECRET_KEY or NOTIFICATION_ENCRYPTION_KEY).",
    );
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

  let body: { deviceCode?: unknown; userCode?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json(
      cliErrorBody(
        CliErrors.invalidInput("Request body must be JSON."),
        requestId,
      ),
      400,
    );
  }
  if (typeof body.deviceCode !== "string" || body.deviceCode.length === 0) {
    return json(
      cliErrorBody(
        CliErrors.invalidInput("deviceCode is required."),
        requestId,
      ),
      400,
    );
  }

  try {
    const started = await startDeviceLogin({
      deviceCode: body.deviceCode,
      userCode: typeof body.userCode === "string" ? body.userCode : undefined,
    });
    return json(
      {
        success: true,
        data: {
          apiMajor: CLI_API_VERSION,
          userCode: started.userCode,
          verificationPath: "/admin/cli/device",
          expiresAt: started.metadata.expiresAt,
          intervalSeconds: 3,
        },
        meta: { apiVersion: CLI_API_VERSION, requestId },
      },
      201,
    );
  } catch (error) {
    if (error instanceof DeviceLoginError) {
      return json(
        cliErrorBody(CliErrors.invalidInput(error.message), requestId),
        400,
      );
    }
    console.error(
      "CLI device start failed:",
      error instanceof Error ? error.message : error,
    );
    return json(
      cliErrorBody(
        CliErrors.serviceUnavailable(
          "Credential storage is temporarily unavailable.",
        ),
        requestId,
      ),
      503,
    );
  }
}
