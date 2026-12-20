import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import BlogView from "../View";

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

  it("gives legacy non-HTTP covers the text-only lead layout", () => {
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
    expect(
      screen.getByRole("heading", { name: "Legacy cover" }).parentElement,
    ).toHaveClass("md:col-span-2");
  });
});
