import { NextResponse } from "next/server";
import {
  CLI_API_VERSION,
  assertCompatibleClient,
  cliResponseHeaders,
  isCliEnabled,
} from "@/lib/cli/dispatch";
import { pollDeviceLogin, DeviceLoginError } from "@/lib/cli/device";
import {
  CliApiError,
  CliErrors,
  cliErrorBody,
  cliSuccessBody,
} from "@/lib/cli/errors";

/**
 * POST /api/cli/v1/device/poll — one poll by the private deviceCode.
 *
 * Public (the CLI has no credential yet): the high-entropy deviceCode
 * digest authorizes the lookup. On `approved` the minted token plaintext
 * is delivered exactly once and the login is consumed server-side.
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

  try {
    assertCompatibleClient(request);
  } catch (error) {
    const failure =
      error instanceof CliApiError
        ? error
        : CliErrors.incompatibleVersion(String(error));
    return json(cliErrorBody(failure, requestId), failure.failure.status);
  }

  let body: { deviceCode?: unknown };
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
    const result = await pollDeviceLogin({ deviceCode: body.deviceCode });
    if (result.status === "approved") {
      return json(
        {
          success: true,
          data: {
            status: "approved",
            token: result.token,
            tokenName: result.metadata.userCode,
            expiresAt: result.metadata.expiresAt,
          },
          meta: { apiVersion: CLI_API_VERSION, requestId },
        },
        200,
      );
    }
    return json(
      {
        success: true,
        data: { status: result.status },
        meta: { apiVersion: CLI_API_VERSION, requestId },
      },
      200,
    );
  } catch (error) {
    if (error instanceof DeviceLoginError) {
      return json(
        cliErrorBody(CliErrors.invalidInput(error.message), requestId),
        400,
      );
    }
    console.error(
      "CLI device poll failed:",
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
