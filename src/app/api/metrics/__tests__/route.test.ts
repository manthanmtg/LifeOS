/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { GET, POST } from "../route";
import { NextRequest } from "next/server";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  verifyToken: vi.fn(),
}));

import { getDb } from "@/lib/mongodb";
import { cookies } from "next/headers";
import { verifyToken } from "@/lib/auth";

describe("Metrics API Route", () => {
  let mockDb: any;
  let mockCollection: any;
  let mockFind: any;
  let mockInsertOne: any;

  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(cookies).mockReturnValue({
      get: vi.fn().mockReturnValue(undefined),
    } as any);
    vi.mocked(verifyToken).mockResolvedValue(null);

    mockInsertOne = vi.fn().mockResolvedValue({ acknowledged: true });
    mockFind = {
      sort: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      toArray: vi.fn().mockResolvedValue([]),
    };
    mockCollection = {
      find: vi.fn().mockReturnValue(mockFind),
      insertOne: mockInsertOne,
    };
    mockDb = {
      collection: vi.fn().mockReturnValue(mockCollection),
    };
    vi.mocked(getDb).mockResolvedValue(mockDb as any);
  });

  describe("GET /api/metrics", () => {
    const range =
      "from=2026-12-01T00:00:00.000Z&until=2026-12-22T12:00:00.000Z";
    it("pages through identical timestamps in descending id order", async () => {
      const before = "2026-12-02T12:00:00.000Z";
      const id = "507f1f77bcf86cd799439011";
      mockFind.toArray.mockResolvedValueOnce(
        Array.from({ length: 5001 }, () => ({ _id: id, timestamp: before })),
      );
      const page = await GET(
        new NextRequest("http://localhost/api/metrics?" + range),
      );
      expect(page.headers.get("X-Metrics-More")).toBe("1");
      expect((await page.json()).data).toHaveLength(5000);
      const last = await GET(
        new NextRequest(
          "http://localhost/api/metrics?" +
            range +
            "&before=" +
            before +
            "&id=" +
            id,
        ),
      );
      expect(mockFind.sort).toHaveBeenCalledWith({ timestamp: -1, _id: -1 });
      const query = mockCollection.find.mock.calls[1][0];
      expect(query.$or[0].timestamp.$lt).toBe(before);
      expect(query.$or[1].timestamp).toBe(before);
      expect(query.$or[1]._id.$lt.toString()).toBe(id);
      expect(last.headers.get("X-Metrics-More")).toBeNull();
    });

    it("rejects invalid cursors and distinguishes a failed read from a quiet period", async () => {
      const url = "http://localhost/api/metrics?" + range;
      expect((await GET(new NextRequest(url + "&before=bad"))).status).toBe(
        400,
      );
      vi.mocked(getDb).mockRejectedValueOnce(new Error("DB down"));
      const spy = vi.spyOn(console, "error").mockImplementation(() => {});
      const response = await GET(new NextRequest(url));
      spy.mockRestore();
      expect(response.status).toBe(503);
    });
    it("returns metrics with default days (30)", async () => {
      const req = new NextRequest(new URL("http://localhost/api/metrics"));
      const response = await GET(req);

      expect(response.status).toBe(200);
      expect(mockDb.collection).toHaveBeenCalledWith("metrics");
      expect(mockCollection.find).toHaveBeenCalledWith({
        timestamp: { $gte: expect.any(String) },
      });

      const sinceArg = mockCollection.find.mock.calls[0][0].timestamp.$gte;
      const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000)
        .toISOString()
        .slice(0, 10);
      expect(sinceArg.slice(0, 10)).toBe(thirtyDaysAgo);
    });

    it("respects custom days parameter", async () => {
      const req = new NextRequest(
        new URL("http://localhost/api/metrics?days=7"),
      );
      const response = await GET(req);

      expect(response.status).toBe(200);
      const sinceArg = mockCollection.find.mock.calls[0][0].timestamp.$gte;
      const sevenDaysAgo = new Date(Date.now() - 7 * 86400000)
        .toISOString()
        .slice(0, 10);
      expect(sinceArg.slice(0, 10)).toBe(sevenDaysAgo);
    });

    it("clips days parameter between 1 and 365", async () => {
      // Test lower bound
      const reqLow = new NextRequest(
        new URL("http://localhost/api/metrics?days=0"),
      );
      await GET(reqLow);
      let sinceArg = mockCollection.find.mock.calls[0][0].timestamp.$gte;
      let expected = new Date(Date.now() - 1 * 86400000)
        .toISOString()
        .slice(0, 10);
      expect(sinceArg.slice(0, 10)).toBe(expected);

      // Test upper bound
      const reqHigh = new NextRequest(
        new URL("http://localhost/api/metrics?days=400"),
      );
      await GET(reqHigh);
      sinceArg = mockCollection.find.mock.calls[1][0].timestamp.$gte;
      expected = new Date(Date.now() - 365 * 86400000)
        .toISOString()
        .slice(0, 10);
      expect(sinceArg.slice(0, 10)).toBe(expected);
    });

    it("returns empty array and 200 on database error (graceful degradation)", async () => {
      vi.mocked(getDb).mockRejectedValue(new Error("DB Error"));
      const req = new NextRequest(new URL("http://localhost/api/metrics"));

      // Mock console.error to avoid cluttering test output
      const consoleSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});

      const response = await GET(req);

      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body).toEqual({ success: true, data: [] });
      expect(consoleSpy).toHaveBeenCalled();

      consoleSpy.mockRestore();
    });
  });

  describe("POST /api/metrics", () => {
    it("successfully records a metric event for an admin", async () => {
      // Mock admin session
      vi.mocked(cookies).mockReturnValue({
        get: vi.fn().mockReturnValue({ value: "valid-token" }),
      } as any);
      vi.mocked(verifyToken).mockResolvedValue({ role: "admin" });

      const metricData = {
        path: "/dashboard",
        module: "todo",
        action: "complete",
        label: "Task 1",
        value: 1,
        device_type: "mobile",
        is_admin: true,
        metadata: { extra: "data" },
      };

      const req = new NextRequest(new URL("http://localhost/api/metrics"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "user-agent": "Mozilla/5.0",
          "x-forwarded-for": "1.2.3.4",
        },
        body: JSON.stringify(metricData),
      });

      const response = await POST(req);

      expect(response.status).toBe(200);
      expect(mockInsertOne).toHaveBeenCalled();

      const insertedEvent = mockInsertOne.mock.calls[0][0];
      expect(insertedEvent.is_admin).toBe(true);
    });

    it("prevents is_admin spoofing for unauthenticated requests", async () => {
      // No cookies/token mocked (default beforeEach handles this)

      const metricData = {
        path: "/public",
        is_admin: true, // Spoofed value
      };

      const req = new NextRequest(new URL("http://localhost/api/metrics"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(metricData),
      });

      const response = await POST(req);

      expect(response.status).toBe(200);
      const insertedEvent = mockInsertOne.mock.calls[0][0];
      expect(insertedEvent.is_admin).toBe(false); // Should be forced to false
    });

    it("owns provenance and strips record data, query values and referral paths", async () => {
      const response = await POST(
        new NextRequest("http://localhost/api/metrics", {
          method: "POST",
          body: JSON.stringify({
            module: "emi_tracker",
            action: "update",
            path: "/admin/emi-tracker/secret?key=secret",
            referrer: "https://example.org/shared/notes/secret",
            label: "secret",
            value: 10,
            metadata: { key: "secret" },
            source: "cli",
            schema_version: 17,
            is_admin: true,
          }),
        }),
      );
      expect(response.status).toBe(200);
      const event = mockInsertOne.mock.calls[0][0];
      expect(event).toMatchObject({
        module: "emi-tracker",
        path: "/admin/emi-tracker",
        source: "browser",
        schema_version: 1,
        is_admin: false,
        metadata: {},
        value: null,
        referrer: "https://example.org",
      });
      expect(JSON.stringify(event)).not.toContain("secret");
    });
    it.each([
      { path: "/shared/new-module/token" },
      { path: "/admin/cli/link" },
      { action: "cli_list" },
    ])("rejects private paths and reserved CLI actions", async (input) => {
      expect(
        (
          await POST(
            new NextRequest("http://localhost/api/metrics", {
              method: "POST",
              body: JSON.stringify(input),
            }),
          )
        ).status,
      ).toBe(400);
      expect(mockInsertOne).not.toHaveBeenCalled();
    });

    it("uses default values for missing fields", async () => {
      const req = new NextRequest(new URL("http://localhost/api/metrics"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });

      const response = await POST(req);

      expect(response.status).toBe(200);
      const insertedEvent = mockInsertOne.mock.calls[0][0];
      expect(insertedEvent.path).toBe("/");
      expect(insertedEvent.module).toBe("core");
      expect(insertedEvent.action).toBe("view");
      expect(insertedEvent.device_type).toBe("unknown");
      expect(insertedEvent.is_admin).toBe(false);
      expect(insertedEvent.metadata).toEqual({});
    });

    it("fails validation for excessively long strings", async () => {
      const longString = "a".repeat(1000);
      const req = new NextRequest(new URL("http://localhost/api/metrics"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          path: longString,
        }),
      });

      const response = await POST(req);
      expect(response.status).toBe(400); // ApiValidationError
      expect(mockInsertOne).not.toHaveBeenCalled();
    });

    it("returns validation errors for malformed JSON", async () => {
      const req = new NextRequest(new URL("http://localhost/api/metrics"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{",
      });

      const response = await POST(req);

      expect(response.status).toBe(400);
      expect(mockInsertOne).not.toHaveBeenCalled();
    });

    it("generates consistent session_id for the same browser and day", async () => {
      for (let i = 0; i < 2; i++)
        await POST(
          new NextRequest("http://localhost/api/metrics", {
            method: "POST",
            body: "{}",
          }),
        );
      const [a, b] = mockInsertOne.mock.calls;
      expect(a[0].session_id).toMatch(/^[a-f0-9]{12}$/);
      expect(b[0].session_id).toEqual(a[0].session_id);
    });

    it("returns 500 on database error during POST", async () => {
      vi.mocked(getDb).mockRejectedValue(new Error("DB Error"));
      const req = new NextRequest(new URL("http://localhost/api/metrics"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });

      const consoleSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});
      const response = await POST(req);

      expect(response.status).toBe(500);
      const body = await response.json();
      expect(body.error).toBe("Failed to record metric");

      consoleSpy.mockRestore();
    });
  });
});
