import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import BlogCover from "../components/BlogCover";

describe("BlogCover", () => {
  it("keeps a labelled neutral placeholder when an image fails and retries a new source", () => {
    const { rerender } = render(
      <BlogCover
        src="https://example.com/missing.jpg"
        alt="Mountain"
        className="aspect-[5/4] bg-zinc-900"
      />,
    );
    fireEvent.error(screen.getByRole("img", { name: "Mountain" }));
    expect(screen.getByRole("img", { name: "Mountain" }).tagName).toBe("DIV");
    expect(screen.getByRole("img", { name: "Mountain" })).toHaveClass(
      "aspect-[5/4]",
    );
    rerender(
      <BlogCover
        src="https://example.com/new.jpg"
        alt="Mountain"
        className="aspect-[5/4] bg-zinc-900"
      />,
    );
    expect(screen.getByRole("img", { name: "Mountain" }).tagName).toBe("IMG");
  });
});
