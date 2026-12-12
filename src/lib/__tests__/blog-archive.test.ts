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
