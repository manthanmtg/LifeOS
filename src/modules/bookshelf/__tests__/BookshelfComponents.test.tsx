import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import BookCard from "../components/BookCard";
import BookshelfFilters from "../components/BookshelfFilters";
import type { Book } from "../components/types";

const sampleBook: Book = {
  _id: "book-1",
  created_at: "2026-08-28T00:00:00.000Z",
  payload: {
    title: "Designing Data-Intensive Applications",
    author: "Martin Kleppmann",
    status: "reading",
    current_page: 180,
    total_pages: 600,
    rating: 5,
    cover_url: "https://example.com/cover.jpg",
    tags: ["systems", "databases"],
  },
};

describe("BookCard", () => {
  it("sizes the cover proportionally to available card width and shows reading progress", () => {
    render(
      <BookCard
        book={sampleBook}
        index={0}
        now={new Date("2026-12-14T14:00:00.000Z")}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    const coverImage = screen.getByRole("img", {
      name: sampleBook.payload.title,
    });
    const coverWrapper = coverImage.parentElement?.parentElement;
    expect(coverWrapper).toHaveClass("w-[22%]", "min-w-14", "aspect-[2/3]");

    const progress = screen.getByRole("progressbar", {
      name: "Reading progress",
    });
    expect(progress).toHaveAttribute("aria-valuenow", "180");
    expect(progress).toHaveAttribute("aria-valuemax", "600");
    expect(screen.getByText("180/600 pages")).toBeInTheDocument();
    expect(screen.getByText("30%")).toBeInTheDocument();
  });
});

describe("BookshelfFilters", () => {
  it("supports search and status filtering without rigid min-width overflow", () => {
    const onSearchChange = vi.fn();
    const onStatusFilterChange = vi.fn();

    render(
      <BookshelfFilters
        searchQuery=""
        onSearchChange={onSearchChange}
        statusFilter="all"
        onStatusFilterChange={onStatusFilterChange}
        sortField="created_at"
        onSortFieldChange={vi.fn()}
        sortDirection="desc"
        onSortDirectionChange={vi.fn()}
        totalVisible={4}
        totalBooks={10}
      />,
    );

    const searchInput = screen.getByRole("textbox", { name: "Search books" });
    expect(searchInput.parentElement).toHaveClass("min-w-0");
    expect(searchInput.parentElement).not.toHaveClass("min-w-[220px]");

    fireEvent.change(searchInput, { target: { value: "Dune" } });
    expect(onSearchChange).toHaveBeenCalledWith("Dune");

    const readingChip = screen.getByRole("button", { name: "Reading" });
    fireEvent.click(readingChip);
    expect(onStatusFilterChange).toHaveBeenCalledWith("reading");
  });
});
