/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createReadingAdapter } from "../adapters/reading";
import { MockCollection, mockDb } from "./mongo-mock";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
  default: vi.fn(),
}));

describe("reading adapter", () => {
  let content: MockCollection;
  let db: any;
  let adapter: ReturnType<typeof createReadingAdapter>;

  beforeEach(() => {
    vi.clearAllMocks();
    content = new MockCollection();
    db = mockDb({ content }) as any;
    adapter = createReadingAdapter();
  });

  it("derives source_domain, auto-sets read_at, and filters reading items", async () => {
    const item = await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          url: "https://www.example.com/articles/consensus",
          title: "Consensus Algorithms",
          type: "paper",
          priority: "high",
          tags: ["Systems", "Distributed"],
        },
      },
    });
    expect(item.status).toBe(201);
    expect((item.data.payload as any).source_domain).toBe("example.com");

    await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          url: "https://podcast.example.org/ep1",
          title: "Episode 1",
          type: "podcast",
          priority: "low",
          is_read: true,
          read_at: "2026-12-01",
          tags: ["audio"],
        },
      },
    });

    const unread = await adapter.list({
      db,
      query: new URLSearchParams({
        read: "false",
        priority: "high",
        type: "paper",
      }),
      body: null,
    });
    expect(unread.data).toHaveLength(1);
    expect((unread.data[0].payload as any).title).toBe("Consensus Algorithms");

    const byTag = await adapter.list({
      db,
      query: new URLSearchParams({ tag: "distributed" }),
      body: null,
    });
    expect(byTag.data).toHaveLength(1);

    const bySearch = await adapter.list({
      db,
      query: new URLSearchParams({ search: "podcast.example" }),
      body: null,
    });
    expect(bySearch.data).toHaveLength(1);

    const updated = await adapter.update({
      db,
      id: item.data.id,
      query: new URLSearchParams(),
      body: {
        version: item.data.version,
        input: { is_read: true },
      },
    });
    expect((updated.data.payload as any).is_read).toBe(true);
    expect(typeof (updated.data.payload as any).read_at).toBe("string");

    await expect(
      adapter.list({
        db,
        query: new URLSearchParams({ priority: "urgent" }),
        body: null,
      }),
    ).rejects.toMatchObject({
      failure: { status: 400, code: "INVALID_INPUT" },
    });
  });
});
