// @vitest-environment node
import { NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DeviceLoginMetadata } from "@/lib/cli/device";

const mockRequireBrowserSession = vi.fn();
const mockIsCliEnabled = vi.fn();
const mockApproveDeviceLogin = vi.fn();

vi.mock("@/lib/cli/dispatch", () => ({
  CLI_API_VERSION: 1,
  cliResponseHeaders: () => ({
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  }),
  isCliEnabled: () => mockIsCliEnabled(),
}));

vi.mock("@/lib/cli/admin-auth", () => ({
  isAdminAuthCheck: (value: unknown) =>
    typeof value === "object" &&
    value !== null &&
    "requestId" in value &&
    (value as { ok?: boolean }).ok === true,
  requireBrowserSession: (request: Request) =>
    mockRequireBrowserSession(request),
  noStoreJson: (payload: unknown, status: number, requestId: string) =>
    NextResponse.json(payload, {
      status,
      headers: {
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Request-Id": requestId,
      },
    }),
}));

vi.mock("@/lib/cli/device", async () => {
  class DeviceLoginError extends Error {
    readonly notFound: boolean;
    readonly conflict: boolean;
    readonly metadata: DeviceLoginMetadata | null;

    constructor(
      message: string,
      options: {
        notFound?: boolean;
        conflict?: boolean;
        metadata?: DeviceLoginMetadata | null;
      } = {},
    ) {
      super(message);
      this.name = "DeviceLoginError";
      this.notFound = options.notFound ?? false;
      this.conflict = options.conflict ?? false;
      this.metadata = options.metadata ?? null;
    }
  }

  return {
    DeviceLoginError,
    approveDeviceLogin: (input: unknown) => mockApproveDeviceLogin(input),
  };
});

import { DeviceLoginError } from "@/lib/cli/device";
import { POST } from "../route";

const REQUEST_ID = "req-approve-test-1";

function makeRequest(body: unknown, rawBody?: string) {
  return new Request("http://localhost:3091/api/admin/cli-device/approve", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: rawBody ?? JSON.stringify(body),
  });
}

const VALID_BODY = {
  userCode: "ABC-DEF",
  name: "work-laptop",
  mode: "read",
  lifetimeDays: 30,
};

const APPROVED_METADATA: DeviceLoginMetadata = {
  state: "approved",
  userCode: "ABC-DEF",
  createdAt: "2027-01-02T11:30:00.000Z",
  expiresAt: "2027-01-02T11:40:00.000Z",
  approvedAt: "2027-01-02T11:35:00.000Z",
};

describe("POST /api/admin/cli-device/approve", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireBrowserSession.mockResolvedValue({
      ok: true,
      requestId: REQUEST_ID,
    });
    mockIsCliEnabled.mockReturnValue(true);
    mockApproveDeviceLogin.mockResolvedValue(APPROVED_METADATA);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("approves a valid read/30-day device login and returns no-store headers", async () => {
    const response = await POST(makeRequest(VALID_BODY));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("X-Request-Id")).toBe(REQUEST_ID);
    expect(body).toEqual({
      success: true,
      data: APPROVED_METADATA,
      meta: {
        apiVersion: 1,
        requestId: REQUEST_ID,
      },
    });
    expect(mockApproveDeviceLogin).toHaveBeenCalledWith(VALID_BODY);
  });

  it("accepts write mode with a 90-day lifetime", async () => {
    const writeBody = {
      userCode: "XYZ-234",
      name: "ci-runner",
      mode: "write",
      lifetimeDays: 90,
    };

    const response = await POST(makeRequest(writeBody));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(mockApproveDeviceLogin).toHaveBeenCalledWith(writeBody);
  });

  it("returns the auth guard response directly when session check fails", async () => {
    const guardResponse = NextResponse.json(
      { success: false, error: { code: "INVALID_TOKEN" } },
      { status: 401 },
    );
    mockRequireBrowserSession.mockResolvedValue(guardResponse);

    const response = await POST(makeRequest(VALID_BODY));

    expect(response).toBe(guardResponse);
    expect(response.status).toBe(401);
    expect(mockIsCliEnabled).not.toHaveBeenCalled();
    expect(mockApproveDeviceLogin).not.toHaveBeenCalled();
  });

  it("returns 404 CLI_DISABLED when the CLI feature flag is off", async () => {
    mockIsCliEnabled.mockReturnValue(false);

    const response = await POST(makeRequest(VALID_BODY));
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("CLI_DISABLED");
    expect(body.meta.requestId).toBe(REQUEST_ID);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(mockApproveDeviceLogin).not.toHaveBeenCalled();
  });

  it("returns 400 INVALID_INPUT for malformed JSON bodies", async () => {
    const response = await POST(makeRequest(null, "{not-json"));
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("INVALID_INPUT");
    expect(body.error.message).toBe("Request body must be JSON.");
    expect(mockApproveDeviceLogin).not.toHaveBeenCalled();
  });

  it.each([
    ["missing userCode", { ...VALID_BODY, userCode: undefined }],
    ["empty userCode", { ...VALID_BODY, userCode: "" }],
    ["non-string userCode", { ...VALID_BODY, userCode: 123456 }],
  ])("returns 400 for %s", async (_label, payload) => {
    const response = await POST(makeRequest(payload));
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error.code).toBe("INVALID_INPUT");
    expect(body.error.message).toBe("userCode is required.");
    expect(mockApproveDeviceLogin).not.toHaveBeenCalled();
  });

  it("returns 400 when mode is not read or write", async () => {
    const response = await POST(makeRequest({ ...VALID_BODY, mode: "admin" }));
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error.code).toBe("INVALID_INPUT");
    expect(body.error.message).toBe("mode must be 'read' or 'write'.");
    expect(mockApproveDeviceLogin).not.toHaveBeenCalled();
  });

  it("returns 400 when lifetimeDays is not 30 or 90", async () => {
    const response = await POST(
      makeRequest({ ...VALID_BODY, lifetimeDays: 60 }),
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error.code).toBe("INVALID_INPUT");
    expect(body.error.message).toBe("lifetimeDays must be 30 or 90.");
    expect(mockApproveDeviceLogin).not.toHaveBeenCalled();
  });

  it("returns 400 when name is not a string", async () => {
    const response = await POST(makeRequest({ ...VALID_BODY, name: 42 }));
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error.code).toBe("INVALID_INPUT");
    expect(body.error.message).toBe("name is required.");
    expect(mockApproveDeviceLogin).not.toHaveBeenCalled();
  });

  it.each([
    [
      "notFound",
      new DeviceLoginError("Code not found.", { notFound: true }),
      404,
    ],
    [
      "conflict",
      new DeviceLoginError("Token name already exists.", { conflict: true }),
      409,
    ],
    ["validation/default", new DeviceLoginError("Token name is invalid."), 400],
  ])(
    "maps %s DeviceLoginError to the expected HTTP status",
    async (_label, error, expectedStatus) => {
      mockApproveDeviceLogin.mockRejectedValue(error);

      const response = await POST(makeRequest(VALID_BODY));
      const body = await response.json();

      expect(response.status).toBe(expectedStatus);
      expect(body.success).toBe(false);
      expect(body.error.code).toBe("CONFLICT");
      expect(body.error.message).toBe(error.message);
      expect(body.error.hint).toBe(
        "Check the code and the token list, then retry.",
      );
      expect(body.meta.requestId).toBe(REQUEST_ID);
    },
  );

  it("returns 503 and logs error message when storage throws an Error", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockApproveDeviceLogin.mockRejectedValue(new Error("mongo unavailable"));

    const response = await POST(makeRequest(VALID_BODY));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("SERVICE_UNAVAILABLE");
    expect(body.error.message).toBe("Credential storage is unavailable.");
    expect(errorSpy).toHaveBeenCalledWith(
      "CLI device approval failed:",
      "mongo unavailable",
    );
  });

  it("returns 503 and logs raw value when storage throws a non-Error", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockApproveDeviceLogin.mockRejectedValue("unexpected failure");

    const response = await POST(makeRequest(VALID_BODY));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.error.code).toBe("SERVICE_UNAVAILABLE");
    expect(errorSpy).toHaveBeenCalledWith(
      "CLI device approval failed:",
      "unexpected failure",
    );
  });
});
