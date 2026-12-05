/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Route-level guard behaviour for the token manager management boundary.
 * The bearer-PAT refusal runs before any request-scope API is touched, so
 * it is testable in isolation; the cookie-session branches execute inside
 * Next's request scope in production and are covered by the shared
 * implementation (they were unchanged from the pre-token-manager route).
 */

import { requireBrowserSession } from "@/lib/cli/admin-auth";
import {
  POST as createRoute,
  GET as listRoute,
} from "@/app/api/admin/cli-token/route";
import {
  POST as rotateRoute,
} from "@/app/api/admin/cli-token/[tokenId]/rotate/route";
import {
  POST as revokeRoute,
} from "@/app/api/admin/cli-token/[tokenId]/revoke/route";
import {
  DELETE as deleteRoute,
} from "@/app/api/admin/cli-token/[tokenId]/route";

describe("token manager routes: management boundary", () => {
  it("refuses bearer PATs on the collection route", async () => {
    const response = await listRoute(
      new Request("http://localhost/api/admin/cli-token", {
        headers: { authorization: "Bearer lifeos_pat_x" },
      }),
    );
    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body.error.message).toContain("browser session");
  });

  it("refuses bearer PATs on the create route", async () => {
    const response = await createRoute(
      new Request("http://localhost/api/admin/cli-token", {
        method: "POST",
        headers: {
          authorization: "Bearer lifeos_pat_x",
          "content-type": "application/json",
        },
        body: JSON.stringify({ name: "x", mode: "read", lifetimeDays: 30 }),
      }),
    );
    expect(response.status).toBe(401);
  });

  it("refuses bearer PATs on every per-token subroute", async () => {
    const context = { params: Promise.resolve({ tokenId: "t1" }) };
    const base = {
      headers: { authorization: "Bearer lifeos_pat_x" },
    } as RequestInit;

    const rotate = await rotateRoute(
      new Request("http://localhost/x", { method: "POST", ...base }),
      context,
    );
    expect(rotate.status).toBe(401);

    const revoke = await revokeRoute(
      new Request("http://localhost/x", { method: "POST", ...base }),
      context,
    );
    expect(revoke.status).toBe(401);

    const remove = await deleteRoute(
      new Request("http://localhost/x", { method: "DELETE", ...base }),
      context,
    );
    expect(remove.status).toBe(401);

    const guard = await requireBrowserSession(
      new Request("http://localhost/x", { ...base }),
    );
    // A guard refusal is always a NextResponse, never an auth check.
    expect("requestId" in guard).toBe(false);
    expect((guard as Response).status).toBe(401);
  });
});
