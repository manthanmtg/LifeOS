/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createBlogAdapter } from "../adapters/blog";
import { MockCollection, mockDb } from "./mongo-mock";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
  default: vi.fn(),
}));

describe("blog adapter", () => {
  let content: MockCollection;
  let db: any;
  let adapter: ReturnType<typeof createBlogAdapter>;

  beforeEach(() => {
    vi.clearAllMocks();
    content = new MockCollection();
    db = mockDb({ content }) as any;
    adapter = createBlogAdapter();
  });

  it("filters blog posts by status, tag, and search and normalizes published_at", async () => {
    const post = await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          title: "Release Notes",
          slug: "release-notes",
          content: "# Release 1.10\nAll new CLI filters.",
          status: "published",
          published_at: "2026-12-05",
          tags: ["Release", "CLI"],
        },
      },
    });
    expect(post.status).toBe(201);
    expect((post.data.payload as any).published_at).toBe(
      "2026-12-05T00:00:00.000Z",
    );

    await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          title: "Draft Ideas",
          slug: "draft-ideas",
          content: "Working notes",
          status: "draft",
          tags: ["notes"],
        },
      },
    });

    const published = await adapter.list({
      db,
      query: new URLSearchParams({ status: "published" }),
      body: null,
    });
    expect(published.data).toHaveLength(1);
    expect((published.data[0].payload as any).slug).toBe("release-notes");

    const byTag = await adapter.list({
      db,
      query: new URLSearchParams({ tag: "cli" }),
      body: null,
    });
    expect(byTag.data).toHaveLength(1);

    const bySearch = await adapter.list({
      db,
      query: new URLSearchParams({ search: "all new cli" }),
      body: null,
    });
    expect(bySearch.data).toHaveLength(1);

    await expect(
      adapter.list({
        db,
        query: new URLSearchParams({ status: "scheduled" }),
        body: null,
      }),
    ).rejects.toMatchObject({
      failure: { status: 400, code: "INVALID_INPUT" },
    });
  });
  it("filters by slug and versions restore and visibility transitions", async () => {
    const created = await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          title: "Archived post",
          slug: "archived-post",
          content: "Body",
          status: "archived",
          tags: [],
        },
      },
    });
    const id = String(created.data.id);
    const version = String(created.data.version);
    const listed = await adapter.list({
      db,
      query: new URLSearchParams({ slug: "archived-post" }),
      body: null,
    });
    expect(listed.data).toHaveLength(1);
    const restored = await adapter.restore({
      db,
      id,
      query: new URLSearchParams(),
      body: { version },
    });
    expect(restored.data.payload).toMatchObject({ status: "draft" });
    await expect(
      adapter.restore({
        db,
        id,
        query: new URLSearchParams(),
        body: { version: String(restored.data.version) },
      }),
    ).rejects.toMatchObject({ failure: { status: 409 } });
    const privatePost = await adapter["set-visibility"]({
      db,
      id,
      query: new URLSearchParams(),
      body: {
        version: String(restored.data.version),
        input: { public: false },
      },
    });
    expect(privatePost.data.is_public).toBe(false);
    expect(privatePost.data.payload).toMatchObject({ status: "draft" });
  });
});
