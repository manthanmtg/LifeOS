import { describe, expect, it } from "vitest";
import { BlogPostSchema } from "@/lib/schemas";

describe("blog editorial metadata", () => {
  const post = { title: "Field notes", slug: "field-notes", content: "Text" };

  it("accepts legacy posts and trims optional editorial fields", () => {
    expect(BlogPostSchema.parse(post).excerpt).toBeUndefined();
    expect(
      BlogPostSchema.parse({
        ...post,
        excerpt: "  A summary  ",
        cover_image_alt: "  A landscape  ",
      }),
    ).toMatchObject({ excerpt: "A summary", cover_image_alt: "A landscape" });
  });

  it("rejects editorial fields exceeding their limits", () => {
    expect(
      BlogPostSchema.safeParse({ ...post, excerpt: "x".repeat(281) }).success,
    ).toBe(false);
    expect(
      BlogPostSchema.safeParse({ ...post, cover_image_alt: "x".repeat(201) })
        .success,
    ).toBe(false);
  });

  it("rejects blank content without changing meaningful whitespace", () => {
    expect(
      BlogPostSchema.safeParse({ ...post, content: " \n\t " }).success,
    ).toBe(false);
    expect(BlogPostSchema.parse({ ...post, content: "  Text\n" }).content).toBe(
      "  Text\n",
    );
  });
});
