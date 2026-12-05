import "server-only";

import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { cliResponseHeaders } from "@/lib/cli/dispatch";
import { verifyToken } from "@/lib/auth";
import { CliErrors, cliErrorBody } from "@/lib/cli/errors";

/**
 * Shared guard for `/api/admin/cli-token/*` management routes.
 *
 * Cookie session only — a bearer PAT here fails. The proxy requires a real
 * signed admin session before dev bypass and keeps the same-origin check
 * for mutations; every handler repeats the session role check through this
 * helper. Responses are always private and no-store.
 */

export interface AdminAuthCheck {
  ok: boolean;
  requestId: string;
}

export function isAdminAuthCheck(
  value: AdminAuthCheck | NextResponse,
): value is AdminAuthCheck {
  // Response has an `ok` boolean, so `"ok" in value` is always true for a
  // NextResponse — the requestId field is the actual discriminator. This
  // keeps a 401 guard response from being mistaken for an authenticated
  // session.
  return "requestId" in value && (value as AdminAuthCheck).ok === true;
}

export async function requireBrowserSession(
  request: Request,
): Promise<AdminAuthCheck | NextResponse> {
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

export function noStoreJson(
  payload: unknown,
  status: number,
  requestId: string,
) {
  return NextResponse.json(payload, {
    status,
    headers: { ...cliResponseHeaders(), "X-Request-Id": requestId },
  });
}
