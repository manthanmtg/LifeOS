import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isBlogSlugConflict,
  isPublicBlog,
  normalizeBlogPublication,
} from "../blog-publication";

describe("isPublicBlog", () => {
  const published = {
    module_type: "blog_post",
    is_public: true,
    payload: { status: "published" },
  };

  it("accepts a public published blog post", () => {
    expect(isPublicBlog(published)).toBe(true);
  });

  it.each([
    { ...published, module_type: "expense" },
    { ...published, is_public: false },
    { ...published, payload: { status: "draft" } },
    { ...published, payload: null },
  ])(
    "rejects records that do not meet every visibility condition",
    (record) => {
      expect(isPublicBlog(record)).toBe(false);
    },
  );
});

describe("normalizeBlogPublication", () => {
  afterEach(() => vi.useRealTimers());

  it("stamps the first publication without mutating its input", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-02T03:04:05.000Z"));
    const payload = { status: "published" };
    expect(normalizeBlogPublication(payload)).toEqual({
      status: "published",
      published_at: "2026-01-02T03:04:05.000Z",
    });
    expect(payload).toEqual({ status: "published" });
  });

  it("preserves a previous publication date when omitted", () => {
    expect(
      normalizeBlogPublication(
        { status: "draft" },
        { published_at: "2025-01-01" },
      ),
    ).toEqual({ status: "draft", published_at: "2025-01-01" });
  });

  it("keeps an explicitly supplied publication date", () => {
    expect(
      normalizeBlogPublication(
        { status: "published", published_at: "2026-01-01" },
        { published_at: "2025-01-01" },
      ).published_at,
    ).toBe("2026-01-01");
  });

  it("does not stamp an unpublished draft", () => {
    expect(normalizeBlogPublication({ status: "draft" })).toEqual({
      status: "draft",
    });
  });
});

describe("isBlogSlugConflict", () => {
  it.each([
    { code: 11000, keyPattern: { "payload.slug": 1 } },
    { code: 11000, message: "duplicate index: blog_slug_unique" },
  ])("recognizes duplicate slug errors", (error) => {
    expect(isBlogSlugConflict(error)).toBe(true);
  });

  it.each([
    null,
    "duplicate index: blog_slug_unique",
    { code: 11000, keyPattern: { other: 1 } },
    { code: 42, message: "blog_slug_unique" },
  ])("rejects unrelated errors", (error) => {
    expect(isBlogSlugConflict(error)).toBe(false);
  });
});
