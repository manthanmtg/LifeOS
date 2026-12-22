/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PUT } from "../route";
import { getDb } from "@/lib/mongodb";
import { verifyToken } from "@/lib/auth";
import { cookies } from "next/headers";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  verifyToken: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(),
}));

function request(body: unknown) {
  return new Request("http://localhost/api/notifications/settings", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("PUT /api/notifications/settings", () => {
  let findOneAndUpdate: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(cookies).mockResolvedValue({
      get: vi.fn().mockReturnValue({ value: "token" }),
    } as any);
    vi.mocked(verifyToken).mockResolvedValue({ role: "admin" } as any);
    findOneAndUpdate = vi.fn().mockResolvedValue({
      notificationSettings: {
        enabled: true,
        timezone: "Asia/Kolkata",
        deliveryHour: 8,
      },
    });
    vi.mocked(getDb).mockResolvedValue({
      collection: vi.fn().mockReturnValue({ findOneAndUpdate }),
    } as any);
  });

  it("rejects unauthenticated requests inside the route", async () => {
    vi.mocked(verifyToken).mockResolvedValue(null);

    const response = await PUT(request({ enabled: true }));

    expect(response.status).toBe(401);
    expect(findOneAndUpdate).not.toHaveBeenCalled();
  });

  it("patches only the supplied fields without replacing module routes", async () => {
    const response = await PUT(
      request({ enabled: true, timezone: "Asia/Kolkata", deliveryHour: 8 }),
    );

    expect(response.status).toBe(200);
    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { _id: "global" },
      {
        $set: {
          "notificationSettings.enabled": true,
          "notificationSettings.timezone": "Asia/Kolkata",
          "notificationSettings.deliveryHour": 8,
        },
      },
      { returnDocument: "after" },
    );
  });

  it("saves one module without replacing another or clearing the global switch", async () => {
    const route = { enabled: true, channel_ids: [] };
    expect((await PUT(request({ routes: { person: route } }))).status).toBe(
      200,
    );
    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { _id: "global" },
      { $set: { "notificationSettings.routes.person": route } },
      { returnDocument: "after" },
    );
  });

  it("rejects invalid timezones", async () => {
    const response = await PUT(request({ timezone: "Mars/Base" }));

    expect(response.status).toBe(400);
    expect(findOneAndUpdate).not.toHaveBeenCalled();
  });
});
