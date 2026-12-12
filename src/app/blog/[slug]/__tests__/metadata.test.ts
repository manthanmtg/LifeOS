import { beforeEach, describe, expect, it, vi } from "vitest";
import { generateMetadata } from "../layout";
import { getBlogSiteTitle, getPublishedBlogPost } from "@/lib/public-data";

vi.mock("@/lib/public-data", () => ({
  getBlogSiteTitle: vi.fn(),
  getPublishedBlogPost: vi.fn(),
}));

describe("Blog article metadata", () => {
  beforeEach(() => {
    vi.mocked(getBlogSiteTitle).mockResolvedValue("My Journal");
  });
  it("uses the configured site title and public post summary", async () => {
    vi.mocked(getPublishedBlogPost).mockResolvedValue({
      post: {
        _id: "1",
        created_at: "2026-01-01",
        payload: {
          title: "Notes",
          slug: "notes",
          content: "Text",
          status: "published",
          tags: [],
          excerpt: "A short summary",
        },
      },
      relatedPosts: [],
    });
    const metadata = await generateMetadata({
      params: Promise.resolve({ slug: "notes" }),
    });
    expect(metadata.title).toEqual({ absolute: "Notes | Blog | My Journal" });
    expect(metadata.description).toBe("A short summary");
  });
  it("marks unavailable posts as noindex", async () => {
    vi.mocked(getPublishedBlogPost).mockResolvedValue({
      post: null,
      relatedPosts: [],
    });
    const metadata = await generateMetadata({
      params: Promise.resolve({ slug: "missing" }),
    });
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });
});
