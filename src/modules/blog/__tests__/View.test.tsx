import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import BlogView from "../View";

vi.unmock("next/link");

describe("BlogView", () => {
  it("identifies the current topic for assistive technology", () => {
    const { rerender } = render(
      <BlogView initialPosts={[]} topics={["Design", "Code"]} />,
    );
    expect(screen.getByRole("link", { name: "All topics" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "All topics" })).toHaveClass(
      "text-accent",
    );
    rerender(
      <BlogView initialPosts={[]} topics={["Design", "Code"]} tag="design" />,
    );
    expect(screen.getByRole("link", { name: "Design" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(
      screen.getByRole("link", { name: "All topics" }),
    ).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "All topics" })).toHaveClass(
      "text-zinc-400",
    );
  });

  it("renders server-provided posts without a client fetch", () => {
    global.fetch = vi.fn();

    render(
      <BlogView
        initialPosts={[
          {
            _id: "post-1",
            created_at: "2026-08-20T00:00:00.000Z",
            payload: {
              title: "Rendered on the server",
              slug: "rendered-on-the-server",
              content: "A useful post.",
              status: "published",
              tags: [],
            },
          },
        ]}
      />,
    );

    expect(screen.getByText("Rendered on the server")).toBeVisible();
    expect(global.fetch).not.toHaveBeenCalled();
    expect(
      screen.getByRole("searchbox", { name: "Search posts" }),
    ).toBeVisible();
  });

  it("keeps legacy non-HTTP covers out of the lead story", () => {
    render(
      <BlogView
        initialPosts={[
          {
            _id: "post-1",
            created_at: "2026-08-20T00:00:00.000Z",
            payload: {
              title: "Legacy cover",
              slug: "legacy-cover",
              content: "A post.",
              status: "published",
              tags: [],
              cover_image_url: "ftp://example.com/cover.jpg",
            },
          },
        ]}
      />,
    );
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Legacy cover" })).toHaveAttribute(
      "href",
      "/blog/legacy-cover",
    );
  });

  it("keeps searches across topics and pages and replaces broken article artwork", () => {
    const post = {
      _id: "story",
      created_at: "2026-08-20T00:00:00.000Z",
      payload: {
        title: "Island notes",
        slug: "island-notes",
        content: "A trip",
        status: "published" as const,
        tags: ["Field notes"],
        cover_image_url: "https://example.org/story.jpg",
        cover_image_alt: "Sunset",
      },
    };
    render(
      <BlogView
        initialPosts={[post]}
        query="island"
        tag="Field notes"
        totalPages={3}
        page={2}
      />,
    );
    expect(screen.getByRole("link", { name: "All topics" })).toHaveAttribute(
      "href",
      "/blog?q=island",
    );
    expect(screen.getByRole("link", { name: /Older posts/ })).toHaveAttribute(
      "href",
      "/blog?q=island&tag=Field+notes&page=3",
    );
    const cover = screen.getByRole("img", { name: "Sunset" });
    expect(cover).toHaveAttribute("loading", "lazy");
    fireEvent.error(cover);
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getByRole("link", { name: "Island notes" })).toHaveAttribute(
      "href",
      "/blog/island-notes",
    );
  });
});
