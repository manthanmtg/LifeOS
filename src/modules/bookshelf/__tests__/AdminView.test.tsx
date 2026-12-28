import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import BookshelfAdminView from "../AdminView";

vi.mock("next/dynamic", async () => {
  const React = await import("react");

  return {
    default: (
      _loader: () => Promise<{ default: React.ComponentType<unknown> }>,
      options?: { loading?: () => React.ReactNode },
    ) => {
      const Pending = React.lazy(() => new Promise<never>(() => {}));

      const MockDynamic = (props: Record<string, unknown>) => (
        <React.Suspense fallback={options?.loading?.() ?? null}>
          <Pending {...props} />
        </React.Suspense>
      );

      return MockDynamic;
    },
  };
});

const mockBook = {
  _id: "book-1",
  created_at: "2026-08-28T00:00:00.000Z",
  payload: {
    title: "The Left Hand of Darkness",
    author: "Ursula K. Le Guin",
    status: "want_to_read",
    tags: [],
  },
};

vi.mock("@/hooks/useModuleSettings", () => ({
  useModuleSettings: () => ({
    settings: { defaultStatus: "want_to_read", yearlyGoal: 0 },
    updateSettings: vi.fn(),
    saving: false,
  }),
}));

vi.mock("../components/BookshelfMetrics", () => ({
  default: () => <div data-testid="bookshelf-metrics" />,
}));

vi.mock("../components/BookshelfFilters", () => ({
  default: () => <div data-testid="bookshelf-filters" />,
}));

vi.mock("../components/BookCard", () => ({
  default: ({ book }: { book: typeof mockBook }) => (
    <div>{book.payload.title}</div>
  ),
}));

vi.mock("../components/BookSkeleton", () => ({
  default: () => <div data-testid="book-skeleton" />,
}));

describe("BookshelfAdminView", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("shows a retryable error instead of an empty library when loading fails", async () => {
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        json: async () => ({ error: "Service unavailable" }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [mockBook] }),
      });

    render(<BookshelfAdminView />);

    expect(
      await screen.findByRole("alert", {
        name: /couldn't load your library/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("No books found for current filters."),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Retry loading library" }),
    );

    expect(await screen.findByText(mockBook.payload.title)).toBeInTheDocument();
  });

  it("renders skeleton loading fallbacks for dynamically imported panels", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: [mockBook] }),
    });

    render(<BookshelfAdminView />);

    await screen.findByText(mockBook.payload.title);

    fireEvent.click(screen.getByRole("button", { name: "Bookshelf settings" }));
    expect(
      await screen.findByTestId("bookshelf-panel-skeleton"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /add book/i }));
    expect(screen.getAllByTestId("bookshelf-panel-skeleton")).toHaveLength(2);
    expect(screen.queryByText("Loading...")).not.toBeInTheDocument();
  });

  it("leads with filters and books while moving metrics into the Insights dialog", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: [mockBook] }),
    });

    render(<BookshelfAdminView />);

    const bookTitle = await screen.findByText(mockBook.payload.title);
    const filters = screen.getByTestId("bookshelf-filters");

    expect(screen.queryByTestId("bookshelf-metrics")).not.toBeInTheDocument();
    expect(
      filters.compareDocumentPosition(bookTitle) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Insights" }));

    const dialog = await screen.findByRole("dialog", {
      name: /reading insights/i,
    });
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveClass("flex", "flex-col", "max-h-[85dvh]");

    const metrics = screen.getByTestId("bookshelf-metrics");
    expect(metrics).toBeInTheDocument();
    expect(metrics.parentElement).toHaveClass(
      "min-h-0",
      "flex-1",
      "overflow-y-auto",
      "overscroll-contain",
      "pb-[max(1rem,env(safe-area-inset-bottom))]",
    );

    const closeButton = screen.getByRole("button", { name: "Close insights" });
    expect(closeButton).toHaveClass("min-h-[44px]", "min-w-[44px]");

    fireEvent.click(closeButton);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows a compact summary line in the header", async () => {
    const readingBook = {
      ...mockBook,
      _id: "book-2",
      payload: {
        ...mockBook.payload,
        title: "Dune",
        status: "reading",
        current_page: 120,
        total_pages: 412,
      },
    };
    const completedBook = {
      ...mockBook,
      _id: "book-3",
      payload: {
        ...mockBook.payload,
        title: "Earthsea",
        status: "completed",
      },
    };

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: [readingBook, completedBook] }),
    });

    render(<BookshelfAdminView />);

    await screen.findByText("Dune");
    expect(
      screen.getByText(/2 books · 1 reading · 1 completed/i),
    ).toBeInTheDocument();
  });
});
