import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import BookshelfWidget from "../Widget";

describe("BookshelfWidget", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("shows reading stats when no book is in progress", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          total: 4,
          completedCount: 3,
          avgRating: 4.5,
          pagesRead: 1250,
          current: null,
        },
      }),
    });

    render(<BookshelfWidget />);

    expect(await screen.findByText("No book in progress")).toBeInTheDocument();
    expect(screen.getByText("1.3k pages read · 4.5★ avg")).toBeInTheDocument();
  });

  it("keeps the spotlight prompt when idle with no pages or ratings", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          total: 2,
          completedCount: 0,
          avgRating: 0,
          pagesRead: 0,
          current: null,
        },
      }),
    });

    render(<BookshelfWidget />);

    expect(await screen.findByText("No book in progress")).toBeInTheDocument();
    expect(
      screen.getByText("Start one to see your spotlight."),
    ).toBeInTheDocument();
  });

  it("shows the empty state when there are no books", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          total: 0,
          completedCount: 0,
          avgRating: 0,
          pagesRead: 0,
          current: null,
        },
      }),
    });

    render(<BookshelfWidget />);

    expect(await screen.findByText("No books yet")).toBeInTheDocument();
    expect(
      screen.getByText("Add your first book to begin"),
    ).toBeInTheDocument();
  });

  it("shows the unavailable stat and warning highlight when the summary request fails", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
    });

    render(<BookshelfWidget />);

    expect(
      await screen.findByText("Unable to load bookshelf summary"),
    ).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(
      screen.getByText("bookshelf summary unavailable"),
    ).toBeInTheDocument();
    expect(screen.getByText("Open Library to retry")).toBeInTheDocument();
    expect(screen.queryByText("No books yet")).not.toBeInTheDocument();
  });

  it("shows the error state when the summary payload omits data", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({}),
    });

    render(<BookshelfWidget />);

    expect(
      await screen.findByText("Unable to load bookshelf summary"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("bookshelf summary unavailable"),
    ).toBeInTheDocument();
  });
});
