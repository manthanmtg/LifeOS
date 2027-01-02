import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ExpenseSpaceWorkspace from "../ExpenseSpaceWorkspace";
import type { ExpenseSpaceDetail, ExpenseSpaceSummary } from "../../types";

vi.mock("../ExpenseEntryList", () => ({
  default: () => <div data-testid="entry-list" />,
}));
vi.mock("../ExpenseSpaceAnalytics", () => ({
  default: () => <div data-testid="analytics" />,
}));
vi.mock("../ExpenseSpaceDocuments", () => ({
  default: () => <div data-testid="documents" />,
}));
vi.mock("../ExpenseSpaceSettings", () => ({
  default: () => <div data-testid="settings" />,
}));
vi.mock("../ExpenseSpaceShareManager", () => ({
  ShareDialog: () => null,
}));
vi.mock("../MobileSpaceTabs", () => ({
  default: () => null,
}));
vi.mock("../SpaceSummary", () => ({
  default: () => <div data-testid="space-summary" />,
}));

const summary = {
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
  summary: {
    total_spend: 0,
    this_month_spend: 0,
    entry_count: 0,
  },
} as unknown as ExpenseSpaceSummary;

const detail = {
  ...summary,
  entry_count: 0,
  used_category_ids: [],
  used_subcategory_ids: [],
} as unknown as ExpenseSpaceDetail;

const baseProps = {
  phone: false,
  spaceId: "507f1f77bcf86cd799439011",
  summary,
  summaryLoading: false,
  spaces: [summary],
  tab: "expenses" as const,
  onBack: vi.fn(),
  onTabChange: vi.fn(),
  onSpaceUpdated: vi.fn(),
  onUpdate: vi.fn(),
  onDelete: vi.fn(),
  onReload: vi.fn(),
};

describe("ExpenseSpaceWorkspace", () => {
  it("renders a skeleton placeholder in the header action slot while loading the space", () => {
    render(<ExpenseSpaceWorkspace {...baseProps} space={null} />);

    const status = screen.getByRole("status", {
      name: "Loading expense space",
    });
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(status).toHaveClass("motion-safe:animate-pulse");
    expect(screen.getByText("Opening space…")).toHaveClass("sr-only");
    expect(
      screen.queryByRole("button", { name: /Share/i }),
    ).not.toBeInTheDocument();
  });

  it("replaces the loading skeleton with the share action once the space loads", () => {
    render(<ExpenseSpaceWorkspace {...baseProps} space={detail} />);

    expect(
      screen.queryByRole("status", { name: "Loading expense space" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Share/i })).toBeInTheDocument();
  });
});
