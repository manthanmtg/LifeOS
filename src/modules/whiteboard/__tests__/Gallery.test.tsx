import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import Gallery from "../Gallery";
import type { Board } from "../library";

function makeBoard(id: string, name: string, tags: string[]): Board {
  return {
    _id: id,
    module_type: "whiteboard_note",
    is_public: false,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-02T00:00:00.000Z",
    payload: {
      name,
      description: "",
      tags,
      is_favorite: false,
      color_label: "none",
    },
    count: 0,
    preview: [],
  };
}

describe("Gallery", () => {
  it("falls back to all tags when the selected tag is removed from remaining boards", () => {
    const openBoard = vi.fn();
    const initialBoards = [
      makeBoard("b1", "Sprint Plan", ["planning"]),
      makeBoard("b2", "Garden Map", ["home"]),
    ];
    const { rerender } = render(
      <Gallery boards={initialBoards} openBoard={openBoard} />,
    );

    const tagSelect = screen.getByLabelText("Filter by tag");
    fireEvent.change(tagSelect, { target: { value: "planning" } });
    expect(tagSelect).toHaveValue("planning");
    expect(screen.getByText("Sprint Plan")).toBeInTheDocument();
    expect(screen.queryByText("Garden Map")).not.toBeInTheDocument();

    rerender(
      <Gallery
        boards={[makeBoard("b2", "Garden Map", ["home"])]}
        openBoard={openBoard}
      />,
    );

    expect(tagSelect).toHaveValue("");
    expect(screen.getByText("Garden Map")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Clear filters" }),
    ).not.toBeInTheDocument();
  });

  it("clips rounded corners on the compact list container", () => {
    render(
      <Gallery
        boards={[makeBoard("b1", "Sprint Plan", ["planning"])]}
        openBoard={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "List view" }));
    const article = screen.getByRole("article");
    expect(article.parentElement).toHaveClass("overflow-hidden");
  });
});
