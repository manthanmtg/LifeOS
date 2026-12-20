import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi, afterEach } from "vitest";
import BlogLink from "@/modules/blog/components/BlogLink";

const state = vi.hoisted(() => ({ pending: false }));
vi.mock("next/link", () => ({
  default: ({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) => <a href={href}>{children}</a>,
  useLinkStatus: () => state,
}));

describe("Blog navigation", () => {
  afterEach(() => {
    vi.useRealTimers();
    state.pending = false;
  });
  it.each([
    ["/blog?tag=Travel", "Loading posts"],
    ["/blog/example", "Loading article"],
  ])("shows a skeleton only on slow client navigation to %s", (href, label) => {
    vi.useFakeTimers();
    const link = () => <BlogLink href={href}>Read</BlogLink>;
    const { rerender } = render(link());
    expect(screen.getByRole("link", { name: "Read" })).toHaveAttribute(
      "href",
      href,
    );
    expect(screen.queryByRole("status")).toBeNull();
    state.pending = true;
    rerender(link());
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(screen.queryByRole("status")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(screen.getByRole("status", { name: label })).toBeVisible();
    state.pending = false;
    rerender(link());
    expect(screen.queryByRole("status")).toBeNull();
  });
});
