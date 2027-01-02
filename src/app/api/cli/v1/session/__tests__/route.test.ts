// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CliErrors } from "@/lib/cli/errors";

const mockIsCliEnabled = vi.fn();
const mockAssertCompatibleClient = vi.fn();
const mockExtractCliAuthorization = vi.fn();
const mockVerifyCliBearer = vi.fn();

vi.mock("@/lib/cli/dispatch", () => ({
  CLI_API_VERSION: 1,
  cliResponseHeaders: () => ({
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  }),
  isCliEnabled: () => mockIsCliEnabled(),
  assertCompatibleClient: (request: Request) =>
    mockAssertCompatibleClient(request),
  extractCliAuthorization: (request: Request) =>
    mockExtractCliAuthorization(request),
}));

vi.mock("@/lib/cli/token", () => ({
  verifyCliBearer: (token: string | null) => mockVerifyCliBearer(token),
}));

import { GET } from "../route";

function makeRequest(headers: Record<string, string> = {}) {
  return new Request("http://localhost:3091/api/cli/v1/session", {
    method: "GET",
    headers,
  });
}

describe("GET /api/cli/v1/session", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsCliEnabled.mockReturnValue(true);
    mockAssertCompatibleClient.mockReturnValue(undefined);
    mockExtractCliAuthorization.mockReturnValue("lifeos_pat_test_token");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns verified session metadata with private no-store headers", async () => {
    mockVerifyCliBearer.mockResolvedValue({
      generationId: "gen-42",
      tokenName: "laptop",
      mode: "read_write",
      expiresAt: "2027-06-01T00:00:00.000Z",
    });

    const response = await GET(
      makeRequest({ authorization: "Bearer lifeos_pat_test_token" }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("X-Request-Id")).toBeTruthy();
    expect(body).toEqual({
      success: true,
      data: {
        apiMajor: 1,
        generationId: "gen-42",
        tokenName: "laptop",
        mode: "read_write",
        expiresAt: "2027-06-01T00:00:00.000Z",
      },
      meta: {
        apiVersion: 1,
        requestId: response.headers.get("X-Request-Id"),
      },
    });
    expect(mockVerifyCliBearer).toHaveBeenCalledWith("lifeos_pat_test_token");
  });

  it("returns cliDisabled without checking version or token when CLI is disabled", async () => {
    mockIsCliEnabled.mockReturnValue(false);

    const response = await GET(makeRequest());
    const body = await response.json();

    expect(response.status).toBe(CliErrors.cliDisabled().failure.status);
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("CLI_DISABLED");
    expect(body.meta.requestId).toBe(response.headers.get("X-Request-Id"));
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(mockAssertCompatibleClient).not.toHaveBeenCalled();
    expect(mockExtractCliAuthorization).not.toHaveBeenCalled();
    expect(mockVerifyCliBearer).not.toHaveBeenCalled();
  });

  it("returns the CliApiError when client version is incompatible", async () => {
    mockAssertCompatibleClient.mockImplementation(() => {
      throw CliErrors.incompatibleVersion("Client major 2 is unsupported.");
    });

    const response = await GET(
      makeRequest({ "x-lifeos-cli-version": "2.0.0" }),
    );
    const body = await response.json();

    expect(response.status).toBe(426);
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("INCOMPATIBLE_VERSION");
    expect(body.error.message).toBe("Client major 2 is unsupported.");
    expect(mockExtractCliAuthorization).not.toHaveBeenCalled();
    expect(mockVerifyCliBearer).not.toHaveBeenCalled();
  });

  it("wraps non-CliApiError version check failures as incompatibleVersion", async () => {
    mockAssertCompatibleClient.mockImplementation(() => {
      throw new Error("Malformed version header");
    });

    const response = await GET(makeRequest({ "x-lifeos-cli-version": "bad" }));
    const body = await response.json();

    expect(response.status).toBe(426);
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("INCOMPATIBLE_VERSION");
    expect(body.error.message).toContain("Malformed version header");
    expect(mockVerifyCliBearer).not.toHaveBeenCalled();
  });

  it("returns the CliApiError when authorization header extraction fails", async () => {
    mockExtractCliAuthorization.mockImplementation(() => {
      throw CliErrors.invalidToken(
        "This endpoint accepts only an Authorization bearer token.",
      );
    });

    const response = await GET(
      makeRequest({ cookie: "lifeos_token=browser-jwt" }),
    );
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("INVALID_TOKEN");
    expect(body.error.message).toBe(
      "This endpoint accepts only an Authorization bearer token.",
    );
    expect(mockVerifyCliBearer).not.toHaveBeenCalled();
  });

  it("wraps non-CliApiError authorization header failures as invalidToken", async () => {
    mockExtractCliAuthorization.mockImplementation(() => {
      throw new Error("Unexpected header parse failure");
    });

    const response = await GET(makeRequest());
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("INVALID_TOKEN");
    expect(body.error.message).toBe("Invalid authorization header.");
    expect(mockVerifyCliBearer).not.toHaveBeenCalled();
  });

  it("returns 401 invalidToken when verifyCliBearer returns null", async () => {
    mockExtractCliAuthorization.mockReturnValue(null);
    mockVerifyCliBearer.mockResolvedValue(null);

    const response = await GET(makeRequest());
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("INVALID_TOKEN");
    expect(body.error.message).toContain("Settings -> CLI Access");
    expect(mockVerifyCliBearer).toHaveBeenCalledWith(null);
  });

  it("returns 503 serviceUnavailable and logs error message when verification throws an Error", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockVerifyCliBearer.mockRejectedValue(new Error("mongo connection lost"));

    const response = await GET(
      makeRequest({ authorization: "Bearer lifeos_pat_test_token" }),
    );
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("SERVICE_UNAVAILABLE");
    expect(body.error.message).toBe(
      "Credential storage is temporarily unavailable.",
    );
    expect(errorSpy).toHaveBeenCalledWith(
      "CLI session failed:",
      "mongo connection lost",
    );
  });

  it("returns 503 serviceUnavailable when verification throws a non-Error value", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockVerifyCliBearer.mockRejectedValue("unexpected string failure");

    const response = await GET(makeRequest());
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("SERVICE_UNAVAILABLE");
    expect(errorSpy).toHaveBeenCalledWith(
      "CLI session failed:",
      "unexpected string failure",
    );
  });

  it("generates a unique X-Request-Id for each request", async () => {
    mockVerifyCliBearer.mockResolvedValue({
      generationId: "gen-1",
      tokenName: "desktop",
      mode: "read_only",
      expiresAt: null,
    });

    const first = await GET(makeRequest());
    const second = await GET(makeRequest());

    expect(first.headers.get("X-Request-Id")).toBeTruthy();
    expect(second.headers.get("X-Request-Id")).toBeTruthy();
    expect(first.headers.get("X-Request-Id")).not.toBe(
      second.headers.get("X-Request-Id"),
    );
  });
});
