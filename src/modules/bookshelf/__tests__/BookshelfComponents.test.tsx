import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import BookCard from "../components/BookCard";
import BookForm from "../components/BookForm";
import BookSkeleton from "../components/BookSkeleton";
import BookshelfFilters from "../components/BookshelfFilters";
import BookshelfMetrics from "../components/BookshelfMetrics";
import type { Book, BookshelfStats } from "../components/types";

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

describe("BookForm", () => {
  it("exposes accessible close, rating, and error semantics", () => {
    const onClose = vi.fn();
    render(
      <BookForm
        editingBook={null}
        defaultStatus="want_to_read"
        onSave={vi.fn()}
        onClose={onClose}
      />,
    );

    const closeButton = screen.getByRole("button", { name: "Close book form" });
    expect(closeButton).toHaveAttribute("type", "button");
    fireEvent.click(closeButton);
    expect(onClose).toHaveBeenCalledTimes(1);

    const oneStar = screen.getByRole("button", { name: "Rate 1 star" });
    const fourStars = screen.getByRole("button", { name: "Rate 4 stars" });
    expect(oneStar).toHaveAttribute("aria-pressed", "false");
    expect(fourStars).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(fourStars);
    expect(
      screen.getByRole("button", { name: "Rate 4 stars" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("group", { name: "Rating" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Add book" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Title required");
  });
});

describe("BookSkeleton", () => {
  it("exposes an accessible busy status and uses motion-safe shimmer blocks", () => {
    render(<BookSkeleton />);

    const status = screen.getByRole("status", { name: "Loading library" });
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(status.querySelector(".animate-pulse")).toBeNull();
    expect(
      status.querySelector(
        ".motion-safe\\:animate-\\[shimmer_1\\.5s_infinite\\]",
      ),
    ).not.toBeNull();
  });
});

describe("BookshelfMetrics", () => {
  const emptyStats: BookshelfStats = {
    total: 0,
    reading: 0,
    completed: 0,
    wantToRead: 0,
    abandoned: 0,
    goal: 0,
    goalProgress: 0,
    avgRating: 0,
    totalPagesRead: 0,
    avgPagesPerBook: 0,
    completionRate: 0,
    monthlyCompletions: [],
  };

  it("renders an accessible reduced-motion-safe skeleton while loading", () => {
    render(<BookshelfMetrics books={[]} stats={emptyStats} loading />);

    const status = screen.getByRole("status", {
      name: "Loading bookshelf metrics",
    });
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(
      status.querySelectorAll(".motion-safe\\:animate-pulse"),
    ).toHaveLength(6);
    expect(status.querySelectorAll(".animate-pulse")).toHaveLength(0);
    expect(screen.queryByText("Total Books")).not.toBeInTheDocument();
  });
});
