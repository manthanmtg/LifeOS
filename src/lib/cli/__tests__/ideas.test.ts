/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createIdeasAdapter } from "../adapters/ideas";
import { MockCollection, mockDb } from "./mongo-mock";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
  default: vi.fn(),
}));

describe("ideas adapter", () => {
  let content: MockCollection;
  let db: any;
  let adapter: ReturnType<typeof createIdeasAdapter>;

  beforeEach(() => {
    vi.clearAllMocks();
    content = new MockCollection();
    db = mockDb({ content }) as any;
    adapter = createIdeasAdapter();
  });

  it("filters ideas and sets promoted_at automatically when promoted", async () => {
    const idea = await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          title: "Offline Sync",
          description: "Local-first cache",
          category: "Architecture",
          status: "exploring",
          priority: "high",
          tags: ["Sync", "Perf"],
        },
      },
    });
    expect(idea.status).toBe(201);

    await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          title: "Dark Theme",
          status: "raw",
          priority: "low",
          tags: ["ui"],
        },
      },
    });

    const updated = await adapter.update({
      db,
      id: idea.data.id,
      query: new URLSearchParams(),
      body: {
        version: idea.data.version,
        input: { promoted_to_portfolio: true },
      },
    });
    expect((updated.data.payload as any).promoted_to_portfolio).toBe(true);
    expect(typeof (updated.data.payload as any).promoted_at).toBe("string");

    const filtered = await adapter.list({
      db,
      query: new URLSearchParams({
        status: "exploring",
        priority: "high",
        promoted: "true",
      }),
      body: null,
    });
    expect(filtered.data).toHaveLength(1);
    expect((filtered.data[0].payload as any).title).toBe("Offline Sync");

    const byTag = await adapter.list({
      db,
      query: new URLSearchParams({ tag: "perf" }),
      body: null,
    });
    expect(byTag.data).toHaveLength(1);

    const bySearch = await adapter.list({
      db,
      query: new URLSearchParams({ search: "local-first" }),
      body: null,
    });
    expect(bySearch.data).toHaveLength(1);

    await expect(
      adapter.list({
        db,
        query: new URLSearchParams({ status: "bad" }),
        body: null,
      }),
    ).rejects.toMatchObject({
      failure: { status: 400, code: "INVALID_INPUT" },
    });
  });
});
