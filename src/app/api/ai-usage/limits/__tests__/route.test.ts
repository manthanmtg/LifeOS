/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { GET } from "../route";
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

describe("/api/ai-usage/limits", () => {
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
    vi.restoreAllMocks();
  });

  it("masks internal errors and AI provider errors", async () => {
    vi.mocked(getDb).mockResolvedValue({
      collection: vi.fn().mockReturnValue({
        find: vi.fn().mockReturnValue({
          project: vi.fn().mockReturnValue({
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
      }),
    } as any);

    // Mock fetch to fail with sensitive info
    global.fetch = vi
      .fn()
      .mockRejectedValue(new Error("Sensitive internal error"));

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.results[0].error).toBe("Failed to fetch limits");
  });

  it("masks top-level catch block errors", async () => {
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 31_000);
    vi.mocked(getDb).mockRejectedValue(
      new Error("DB Connection string leaked"),
    );

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body.error).toBe("Failed to fetch limits");
  });

  it("records only the highest observed percentage and timestamp on a cache miss", async () => {
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 62_000);
    const updateOne = vi.fn().mockResolvedValue({});
    vi.mocked(getDb).mockResolvedValue({
      collection: () => ({
        updateOne,
        find: () => ({
          project: () => ({
            toArray: async () =>
              ["openai", "anthropic"].map((provider) => ({
                _id: provider,
                name: provider,
                provider,
                admin_api_key: "secret",
              })),
          }),
        }),
      }),
    } as any);
    global.fetch = vi.fn().mockImplementation(
      async () =>
        new Response(null, {
          headers: {
            "x-ratelimit-limit-requests": "100",
            "x-ratelimit-remaining-requests": "10",
            "x-ratelimit-reset-requests": "untrusted",
            "x-ratelimit-limit-tokens": "200",
            "anthropic-ratelimit-requests-limit": "200",
            "anthropic-ratelimit-requests-remaining": "0",
            "anthropic-ratelimit-tokens-limit": "100",
            "anthropic-ratelimit-tokens-remaining": "99",
          },
        }),
    );
    const body = await (await GET()).json();
    await GET();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(updateOne).toHaveBeenCalledTimes(2);
    expect(body.data.results[0].windows).toHaveLength(1);
    for (const [index, used_percent] of [90, 100].entries()) {
      const result = body.data.results[index];
      expect(updateOne).toHaveBeenCalledWith(
        { _id: result.provider_id },
        {
          $set: {
            last_limit_observation: {
              observed_at: result.fetched_at,
              used_percent,
            },
          },
        },
      );
    }
  });
});
