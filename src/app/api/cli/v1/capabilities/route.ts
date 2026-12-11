import { NextResponse } from "next/server";
import {
  CLI_API_VERSION,
  assertCompatibleClient,
  cliResponseHeaders,
  extractCliAuthorization,
  isCliEnabled,
} from "@/lib/cli/dispatch";
import { verifyCliBearer } from "@/lib/cli/token";
import {
  CliApiError,
  CliErrors,
  cliErrorBody,
  cliSuccessBody,
} from "@/lib/cli/errors";
import {
  cliModuleDescriptors,
  cliResources,
  excludedSurfaces,
} from "@/lib/cli/catalog";

/**
 * GET /api/cli/v1/capabilities — the discovery document.
 *
 * Authenticated before the catalog is returned. Describes every module
 * (including planned and ineligible surfaces), each resource, and every
 * action with its requirements, input schema, filters, output kind and
 * effective access for the calling token. Values are data, never executable
 * paths or code.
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

  let token: string | null;
  try {
    token = extractCliAuthorization(request);
  } catch (error) {
    const failure =
      error instanceof CliApiError
        ? error
        : CliErrors.invalidToken("Invalid authorization header.");
    return json(cliErrorBody(failure, requestId), failure.failure.status);
  }

  try {
    const verified = await verifyCliBearer(token);
    if (!verified) {
      const failure = CliErrors.invalidToken(
        "This personal access token is invalid, expired or revoked. Create a new one in Settings -> CLI Access.",
      );
      return json(cliErrorBody(failure, requestId), failure.failure.status);
    }

    const tokenMode = verified.mode;
    const effectiveAccess = (mode: "read" | "write") =>
      mode === "read"
        ? "allowed"
        : tokenMode === "write"
          ? "allowed"
          : "insufficient_scope";

    const resources = cliResources.map((resource) => ({
      name: resource.name,
      owner: resource.owner,
      summary: resource.summary,
      contentType: resource.contentType ?? null,
      actions: resource.actions.map((action) => ({
        name: action.name,
        verb: action.verb,
        mode: action.mode,
        method: action.method,
        requiresId: action.requiresId ?? false,
        requiresParentId: action.requiresParentId ?? false,
        requiresVersion: action.requiresVersion ?? false,
        requiresConfirmation: action.requiresConfirmation ?? false,
        inputSchema: action.inputSchema ?? null,
        filters: action.filters ?? [],
        outputKind: action.outputKind,
        tableColumns: action.tableColumns ?? [],
        state: action.state,
        reason: action.reason ?? null,
        wave: action.wave ?? null,
        uiHint: action.uiHint ?? null,
        requiredModules: action.requiredModules ?? [],
        examples: action.examples ?? [],
        effectiveAccess: effectiveAccess(action.mode),
      })),
    }));

    return json(
      cliSuccessBody(
        {
          apiVersion: CLI_API_VERSION,
          modules: cliModuleDescriptors(),
          resources,
          excludedSurfaces,
          tokenMode,
        },
        requestId,
      ) as unknown,
      200,
    );
  } catch (error) {
    console.error(
      "CLI capabilities failed:",
      error instanceof Error ? error.message : error,
    );
    const failure = CliErrors.serviceUnavailable(
      "Capability storage is temporarily unavailable.",
    );
    return json(cliErrorBody(failure, requestId), failure.failure.status);
  }
}
