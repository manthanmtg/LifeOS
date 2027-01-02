import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ExpenseEntryList from "../ExpenseEntryList";
import type { ExpenseSpaceDocument } from "../../types";

const mockUseExpenseEntries = vi.fn();

vi.mock("../../hooks/useExpenseEntries", () => ({
  useExpenseEntries: (...args: unknown[]) => mockUseExpenseEntries(...args),
}));

vi.mock("../BulkEditDialog", () => ({
  default: () => null,
}));
vi.mock("../ExpenseEntryForm", () => ({
  default: () => null,
}));
vi.mock("../ExpenseSpaceReportDialog", () => ({
  default: () => null,
}));
vi.mock("../LedgerFilters", () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="ledger-filters">{children}</div>
  ),
  field: "",
}));
vi.mock("../LedgerItem", () => ({
  default: () => <div data-testid="ledger-item" />,
}));

const space = {
  _id: "507f1f77bcf86cd799439011",
  module_type: "expense_space",
  is_public: false,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
  payload: {
    name: "Holiday",
    description: "Summer trip",
    currency: "USD",
    status: "active",
    categories: [],
  },
} as unknown as ExpenseSpaceDocument;

const emptyData = {
  entries: [],
  total: 0,
  page: 1,
  pageSize: 25,
  totalPages: 1,
  facets: { paid_to: [] },
};

describe("ExpenseEntryList", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders a skeleton placeholder for the ledger subtitle while loading", () => {
    mockUseExpenseEntries.mockReturnValue({
      data: emptyData,
      loading: true,
      error: null,
      reload: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      remove: vi.fn(),
    });

    render(
      <ExpenseEntryList
        spaceId={space._id}
        space={space}
        onSpaceUpdated={vi.fn()}
        onLedgerChanged={vi.fn()}
      />,
    );

    const status = screen.getByRole("status", {
      name: "Loading expense count",
    });
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(status).toHaveClass("motion-safe:animate-pulse");
    expect(screen.getByText("Loading expenses…")).toHaveClass("sr-only");
    expect(
      screen.getByRole("status", { name: "Loading expense ledger" }),
    ).toBeInTheDocument();
  });

  it("replaces the subtitle skeleton with the expense count once loaded", () => {
    mockUseExpenseEntries.mockReturnValue({
      data: { ...emptyData, total: 3 },
      loading: false,
      error: null,
      reload: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      remove: vi.fn(),
    });

    render(
      <ExpenseEntryList
        spaceId={space._id}
        space={space}
        onSpaceUpdated={vi.fn()}
        onLedgerChanged={vi.fn()}
      />,
    );

    expect(
      screen.queryByRole("status", { name: "Loading expense count" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("3 expenses in this view")).toBeInTheDocument();
  });
});
