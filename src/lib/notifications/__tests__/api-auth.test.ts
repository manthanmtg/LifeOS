import { beforeEach, describe, expect, it, vi } from "vitest";

const { cookies, get, verifyToken } = vi.hoisted(() => ({
  cookies: vi.fn(),
  get: vi.fn(),
  verifyToken: vi.fn(),
}));

vi.mock("next/headers", () => ({ cookies }));
vi.mock("@/lib/auth", () => ({ verifyToken }));

import { requireNotificationAdmin } from "../api-auth";

describe("requireNotificationAdmin", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    cookies.mockResolvedValue({ get });
  });

  it("rejects a missing session cookie without verifying a token", async () => {
    get.mockReturnValue(undefined);
    await expect(requireNotificationAdmin()).resolves.toBe(false);
    expect(get).toHaveBeenCalledWith("lifeos_token");
    expect(verifyToken).not.toHaveBeenCalled();
  });

  it("rejects an empty session cookie", async () => {
    get.mockReturnValue({ value: "" });
    await expect(requireNotificationAdmin()).resolves.toBe(false);
    expect(verifyToken).not.toHaveBeenCalled();
  });

  it("accepts a verified session", async () => {
    get.mockReturnValue({ value: "valid-token" });
    verifyToken.mockResolvedValue({ sub: "admin" });
    await expect(requireNotificationAdmin()).resolves.toBe(true);
    expect(verifyToken).toHaveBeenCalledWith("valid-token");
  });

  it("rejects an invalid session", async () => {
    get.mockReturnValue({ value: "invalid-token" });
    verifyToken.mockResolvedValue(null);
    await expect(requireNotificationAdmin()).resolves.toBe(false);
    expect(verifyToken).toHaveBeenCalledWith("invalid-token");
  });

  it("propagates token verification failures", async () => {
    const error = new Error("verification unavailable");
    get.mockReturnValue({ value: "token" });
    verifyToken.mockRejectedValue(error);
    await expect(requireNotificationAdmin()).rejects.toBe(error);
  });
});
