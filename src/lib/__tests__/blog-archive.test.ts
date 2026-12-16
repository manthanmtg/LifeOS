import { describe, expect, it, vi } from "vitest";
import { getBlogArchive } from "../public-data";
import { getDb } from "../mongodb";

vi.mock("../mongodb", () => ({ getDb: vi.fn() }));

describe("Blog archive", () => {
  it("searches the displayed Markdown fallback excerpt and never returns bodies", async () => {
    const documents = [
      {
        _id: "a",
        created_at: "2026-01-01",
        payload: {
          title: "Journal",
          slug: "journal",
          content: "# Heading\n\nA hidden phrase in the excerpt.",
          status: "published",
          tags: [],
        },
      },
    ];
    vi.mocked(getDb).mockResolvedValue({
      collection: () => ({ find: () => ({ toArray: async () => documents }) }),
    } as never);
    const result = await getBlogArchive("hidden phrase", "", 1);
    expect(result.posts).toHaveLength(1);
    expect(result.posts[0].payload.excerpt).toContain("hidden phrase");
    expect(result.posts[0].payload.content).toBe("");
  });
});

describe("blog archive filtering and pagination", () => {
  const documents = Array.from({ length: 14 }, (_, index) => ({
    _id: String(index),
    created_at: new Date(Date.UTC(2026, 0, index + 1)).toISOString(),
    payload: {
      title: `Post ${index}`,
      slug: `post-${index}`,
      content: "A longer article body",
      status: "published",
      tags: [index % 2 ? "React" : "Travel"],
      excerpt: index === 0 ? "A special journey" : "",
    },
  }));

  function mockArchive() {
    const find = vi.fn(() => ({ toArray: async () => documents }));
    vi.mocked(getDb).mockResolvedValue({
      collection: () => ({ find }),
    } as never);
    return find;
  }

  it("requests only public published posts", async () => {
    const find = mockArchive();
    await getBlogArchive("", "", 1);
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        module_type: "blog_post",
        is_public: true,
        "payload.status": "published",
      }),
      expect.any(Object),
    );
  });

  it("filters by tag without regard to case while retaining all topics", async () => {
    mockArchive();
    const result = await getBlogArchive("", "rEaCt", 1);
    expect(result.posts).toHaveLength(7);
    expect(
      result.posts.every((post) => post.payload.tags.includes("React")),
    ).toBe(true);
    expect(result.topics).toEqual(expect.arrayContaining(["React", "Travel"]));
  });

  it("searches explicit excerpts case insensitively", async () => {
    mockArchive();
    const result = await getBlogArchive("SPECIAL JOURNEY", "", 1);
    expect(result.posts.map((post) => post.payload.slug)).toEqual(["post-0"]);
  });

  it("orders posts newest first and clamps pages to the last page", async () => {
    mockArchive();
    const result = await getBlogArchive("", "", 99);
    expect(result.page).toBe(2);
    expect(result.totalPages).toBe(2);
    expect(result.posts.map((post) => post.payload.slug)).toEqual([
      "post-1",
      "post-0",
    ]);
  });

  it("returns an empty first page when no posts match", async () => {
    mockArchive();
    const result = await getBlogArchive("no such post", "", -1);
    expect(result.posts).toEqual([]);
    expect(result.page).toBe(1);
    expect(result.totalPages).toBe(1);
  });
});
