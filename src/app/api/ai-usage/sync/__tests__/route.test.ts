/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ObjectId } from "mongodb";
import { POST } from "../route";
import { getDb } from "@/lib/mongodb";
import { cookies } from "next/headers";
import { verifyToken } from "@/lib/auth";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  verifyToken: vi.fn(),
}));

function createRequest(body: unknown) {
  return new Request("http://localhost/api/ai-usage/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("/api/ai-usage/sync", () => {
  let consoleErrorSpy: any;

  beforeEach(() => {
    vi.clearAllMocks();
    consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(cookies).mockResolvedValue({
      get: vi.fn().mockReturnValue({ value: "valid-token" }),
    } as any);
    vi.mocked(verifyToken).mockResolvedValue({ role: "admin" } as any);
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it("masks internal errors during sync", async () => {
    const updateOne = vi.fn().mockResolvedValue({});
    vi.mocked(getDb).mockResolvedValue({
      collection: vi.fn().mockReturnValue({
        updateOne,
        find: vi.fn().mockReturnValue({
          project: vi.fn().mockReturnThis(),
          toArray: vi.fn().mockResolvedValue([
            {
              _id: "123",
              name: "OpenAI",
              provider: "openai",
              admin_api_key: "key",
              is_active: true,
            },
          ]),
        }),
      }),
    } as any);

    // Mock fetch to fail with sensitive info
    global.fetch = vi
      .fn()
      .mockRejectedValue(new Error("Sensitive internal error"));

    const response = await POST(createRequest({}));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.results[0].status).toBe("error");
    expect(body.data.results[0].error).toBe("Sync failed");
    expect(updateOne).toHaveBeenCalledWith(
      { _id: "123" },
      {
        $set: {
          last_sync_failed_at: expect.stringMatching(/^\d{4}-\d\d-\d\dT/),
        },
      },
    );
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it("masks top-level catch block errors", async () => {
    vi.mocked(getDb).mockRejectedValue(
      new Error("DB Connection string leaked"),
    );

    const response = await POST(createRequest({}));
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body.error).toBe("Sync failed");
  });

  it("only reads provider fields needed for syncing", async () => {
    const project = vi.fn().mockReturnThis();
    const toArray = vi.fn().mockResolvedValue([
      {
        _id: "provider-1",
        name: "OpenAI",
        provider: "openai",
        admin_api_key: "key",
        is_active: true,
      },
    ]);
    const find = vi.fn().mockReturnValue({ project, toArray });
    const updateOne = vi.fn().mockResolvedValue({});
    const deleteMany = vi.fn().mockResolvedValue({});

    vi.mocked(getDb).mockResolvedValue({
      collection: vi.fn((name: string) => {
        if (name === "ai_providers") return { find, updateOne };
        return { deleteMany, insertMany: vi.fn() };
      }),
    } as any);

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({ data: [], next_page: null }),
    } as any);

    const response = await POST(createRequest({}));

    expect(response.status).toBe(200);
    expect(updateOne).toHaveBeenCalledWith(
      { _id: "provider-1" },
      expect.objectContaining({ $unset: { last_sync_failed_at: "" } }),
    );
    expect(project).toHaveBeenCalledWith({
      _id: 1,
      name: 1,
      provider: 1,
      admin_api_key: 1,
      is_active: 1,
    });
  });

  it("rejects invalid provider_id instead of syncing all providers", async () => {
    for (const provider_id of ["", "not-an-id"]) {
      const response = await POST(createRequest({ provider_id }));
      const body = await response.json();

      expect(response.status).toBe(400);
      expect(body.error).toBe("Validation failed");
    }

    expect(getDb).not.toHaveBeenCalled();
  });

  it("rejects non-integer or out-of-range days", async () => {
    for (const days of [0, 7.5, 91]) {
      const response = await POST(createRequest({ days }));
      const body = await response.json();

      expect(response.status).toBe(400);
      expect(body.error).toBe("Validation failed");
    }

    expect(getDb).not.toHaveBeenCalled();
  });

  it("trims and filters by valid provider_id", async () => {
    const providerId = "507f1f77bcf86cd799439011";
    const project = vi.fn().mockReturnThis();
    const toArray = vi.fn().mockResolvedValue([]);
    const find = vi.fn().mockReturnValue({ project, toArray });

    vi.mocked(getDb).mockResolvedValue({
      collection: vi.fn().mockReturnValue({ find }),
    } as any);

    const response = await POST(
      createRequest({ provider_id: `  ${providerId}  `, days: 7 }),
    );

    expect(response.status).toBe(404);
    expect(find).toHaveBeenCalledWith({
      is_active: true,
      _id: new ObjectId(providerId),
    });
  });
});
