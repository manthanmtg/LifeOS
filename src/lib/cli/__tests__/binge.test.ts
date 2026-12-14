/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ObjectId } from "mongodb";
import { createBingeAdapter } from "../adapters/binge";
import { MockCollection, mockDb } from "./mongo-mock";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
  default: vi.fn(),
}));

describe("binge adapter", () => {
  let content: MockCollection;
  let db: any;
  let adapter: ReturnType<typeof createBingeAdapter>;

  beforeEach(() => {
    vi.clearAllMocks();
    content = new MockCollection();
    db = mockDb({ content }) as any;
    adapter = createBingeAdapter();
  });

  it("summarizes status counts, ratings, and next up", async () => {
    const seed = [
      {
        module_type: "binge_item",
        payload: {
          title: "Dune",
          type: "movie",
          status: "completed",
          rating: 9,
        },
        created_at: "2026-01-10T00:00:00.000Z",
      },
      {
        module_type: "binge_item",
        payload: {
          title: "Severance",
          type: "series",
          status: "watching",
          current_season: 2,
        },
        created_at: "2026-02-01T00:00:00.000Z",
      },
      {
        module_type: "binge_item",
        payload: {
          title: "Frieren",
          type: "anime",
          status: "to_watch",
          recommended_by: "Mika",
        },
        created_at: "2026-03-05T00:00:00.000Z",
      },
      {
        module_type: "binge_item",
        payload: {
          title: "Planet Earth",
          type: "documentary",
          status: "to_watch",
        },
        created_at: "2026-02-20T00:00:00.000Z",
      },
      {
        module_type: "binge_item",
        payload: { title: "Old Show", type: "movie", status: "dropped" },
        created_at: "2025-12-01T00:00:00.000Z",
      },
    ];
    for (const doc of seed) await content.insertOne(doc);

    const result = await adapter.summary({
      db,
      query: new URLSearchParams(),
      body: null,
    });
    expect(result.data).toEqual({
      total: 5,
      to_watch: 2,
      watching: 1,
      completed: 1,
      dropped: 1,
      avg_rating: 9,
      by_type: { movie: 2, series: 1, documentary: 1, anime: 1 },
      // Most recently queued to_watch title wins.
      next_up: {
        id: content.docs[2]._id.toString(),
        title: "Frieren",
        type: "anime",
        recommended_by: "Mika",
        created_at: "2026-03-05T00:00:00.000Z",
      },
    });
  });

  it("returns zeroes and no next_up for an empty watchlist", async () => {
    const result = await adapter.summary({
      db,
      query: new URLSearchParams(),
      body: null,
    });
    expect(result.data).toEqual({
      total: 0,
      to_watch: 0,
      watching: 0,
      completed: 0,
      dropped: 0,
      avg_rating: 0,
      by_type: { movie: 0, series: 0, documentary: 0, anime: 0 },
      next_up: null,
    });
  });

  it("keeps generic CRUD wired to the binge_item content type", async () => {
    const created = await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: { title: "Severance", type: "series", status: "watching" },
      },
    });
    expect(created.data.payload).toMatchObject({
      title: "Severance",
      status: "watching",
    });

    const listed = await adapter.list({
      db,
      query: new URLSearchParams(),
      body: null,
    });
    expect(listed.data).toHaveLength(1);
  });

  it("breaks next_up ties deterministically by record id", async () => {
    const tieDate = "2026-03-05T00:00:00.000Z";
    await content.insertOne({
      module_type: "binge_item",
      payload: { title: "A", type: "movie", status: "to_watch" },
      created_at: tieDate,
    });
    await content.insertOne({
      module_type: "binge_item",
      payload: { title: "B", type: "movie", status: "to_watch" },
      created_at: tieDate,
    });

    const result = await adapter.summary({
      db,
      query: new URLSearchParams(),
      body: null,
    });
    const next = result.data.next_up as { id: string; title: string };
    const expected = content.docs
      .filter((d) => d.payload.status === "to_watch")
      .sort((a, b) => String(b._id).localeCompare(String(a._id)))[0];
    expect(next.id).toBe(String(expected._id as ObjectId));
    expect(next.title).toBe(expected.payload.title);
  });

  it("filters list by status, type, platform, rewatched, and search", async () => {
    const seed = [
      {
        module_type: "binge_item",
        payload: {
          title: "Andor",
          type: "series",
          status: "watching",
          platform: "Disney+",
          genre: "Sci-Fi",
          rewatched: false,
          notes: "Season 2 weekly",
        },
        created_at: "2026-03-01T00:00:00.000Z",
      },
      {
        module_type: "binge_item",
        payload: {
          title: "Dune",
          type: "movie",
          status: "completed",
          platform: "Max",
          genre: "Sci-Fi",
          rewatched: true,
          rewatch_count: 2,
          recommended_by: "Sam",
        },
        created_at: "2026-03-02T00:00:00.000Z",
      },
      {
        module_type: "binge_item",
        payload: {
          title: "Frieren",
          type: "anime",
          status: "to_watch",
          platform: "Crunchyroll",
          genre: "Fantasy",
          rewatched: false,
        },
        created_at: "2026-03-03T00:00:00.000Z",
      },
    ];
    for (const doc of seed) await content.insertOne(doc);

    const byStatus = await adapter.list({
      db,
      query: new URLSearchParams("status=watching"),
      body: null,
    });
    expect(
      byStatus.data.map((d) => (d.payload as { title: string }).title),
    ).toEqual(["Andor"]);

    const byType = await adapter.list({
      db,
      query: new URLSearchParams("type=anime"),
      body: null,
    });
    expect(
      byType.data.map((d) => (d.payload as { title: string }).title),
    ).toEqual(["Frieren"]);

    const byRewatched = await adapter.list({
      db,
      query: new URLSearchParams("rewatched=true"),
      body: null,
    });
    expect(
      byRewatched.data.map((d) => (d.payload as { title: string }).title),
    ).toEqual(["Dune"]);

    const byPlatform = await adapter.list({
      db,
      query: new URLSearchParams("platform=disney%2B"),
      body: null,
    });
    expect(
      byPlatform.data.map((d) => (d.payload as { title: string }).title),
    ).toEqual(["Andor"]);

    const bySearch = await adapter.list({
      db,
      query: new URLSearchParams("search=sam"),
      body: null,
    });
    expect(
      bySearch.data.map((d) => (d.payload as { title: string }).title),
    ).toEqual(["Dune"]);

    const combined = await adapter.list({
      db,
      query: new URLSearchParams("status=completed&search=sci-fi"),
      body: null,
    });
    expect(
      combined.data.map((d) => (d.payload as { title: string }).title),
    ).toEqual(["Dune"]);
  });

  it("rejects invalid filter values on list", async () => {
    await expect(
      adapter.list({
        db,
        query: new URLSearchParams("status=bogus"),
        body: null,
      }),
    ).rejects.toThrow(/status must be one of/);

    await expect(
      adapter.list({
        db,
        query: new URLSearchParams("type=podcast"),
        body: null,
      }),
    ).rejects.toThrow(/type must be one of/);

    await expect(
      adapter.list({
        db,
        query: new URLSearchParams("rewatched=maybe"),
        body: null,
      }),
    ).rejects.toThrow(/rewatched must be true or false/);

    await expect(
      adapter.list({
        db,
        query: new URLSearchParams("unknown=1"),
        body: null,
      }),
    ).rejects.toThrow(/Unknown filter parameter/);
  });
});
