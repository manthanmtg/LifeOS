import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminView from "../AdminView";
import { navigationState, routerMocks } from "@/test/mocks/navigation";

const spaceId = "507f1f77bcf86cd799439011";
const categoryId = "22222222-2222-4222-8222-222222222222";

const space = {
  _id: spaceId,
  module_type: "expense_space",
  is_public: false,
  created_at: "2026-08-01T00:00:00.000Z",
  updated_at: "2026-08-18T00:00:00.000Z",
  payload: {
    space_key: "11111111-1111-4111-8111-111111111111",
    name: "House Renovation",
    currency: "INR",
    number_format: "indian",
    status: "active",
    categories: [
      {
        id: categoryId,
        name: "Other",
        is_active: true,
        subcategories: [],
      },
    ],
  },
  summary: {
    entry_count: 3,
    total_spend: 500,
    this_month_spend: 200,
    last_entry_date: "2026-08-18",
  },
};

const response = (data: unknown, ok = true, status = ok ? 200 : 500) =>
  Promise.resolve({
    ok,
    status,
    json: () =>
      Promise.resolve(
        typeof data === "object" && data !== null
          ? { success: ok, ...data }
          : { success: ok, data },
      ),
  } as Response);

describe("Expense Spaces AdminView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    navigationState.searchParams = new URLSearchParams();
  });

  afterEach(() => vi.unstubAllGlobals());

  it("starts a phone workspace on Overview and keeps explicit ledger links working", async () => {
    const media = window.matchMedia("(width < 48rem)");
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ ...media, matches: true })),
    );
    const fetcher = vi.fn((url: string) =>
      url.endsWith("/" + spaceId)
        ? response({ data: { ...space, entry_count: 3 } })
        : url.includes("/entries")
          ? response({
              data: {
                entries: [],
                total: 0,
                totalPages: 0,
                facets: { paid_to: [] },
              },
            })
          : response({ data: [space] }),
    );
    vi.stubGlobal("fetch", fetcher);
    navigationState.searchParams = new URLSearchParams({ space: spaceId });
    const { rerender } = render(<AdminView />);
    const tabs = await screen.findAllByRole("tab");
    expect(tabs.map((item) => item.textContent)).toEqual([
      "Overview",
      "Ledger",
      "Analytics",
      "Docs",
      "Settings",
    ]);
    expect(screen.getByRole("tabpanel", { name: "Overview" })).toBeVisible();
    expect(screen.getByText("Recent expenses")).toBeVisible();
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(
      fetcher.mock.calls.some(([url]) => url.includes("page_size=3&")),
    ).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "View all" }));
    expect(routerMocks.push).toHaveBeenCalledWith(
      `/admin/expense-spaces?space=${spaceId}&tab=expenses`,
    );
    navigationState.searchParams = new URLSearchParams({
      space: spaceId,
      tab: "expenses",
    });
    rerender(<AdminView />);
    expect(await screen.findByRole("searchbox")).toBeVisible();
    expect(screen.getByRole("tabpanel", { name: "Ledger" })).toBeVisible();
    expect(screen.queryByText("Total spent")).toBeNull();
    navigationState.searchParams = new URLSearchParams({ space: spaceId });
    rerender(<AdminView />);
    expect(
      screen.getByRole("tab", { name: "Overview", selected: true }),
    ).toBeVisible();
    await screen.findByText("No expenses in this view");
  });

  it("shows a rich skeleton until the space list resolves", () => {
    global.fetch = vi.fn(() => new Promise<Response>(() => {}));
    render(<AdminView />);

    expect(
      screen.getByRole("status", { name: /loading expense spaces/i }),
    ).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByText(/create your first expense space/i)).toBeNull();
  });

  it("renders the overview and opens a selected space through URL state", async () => {
    global.fetch = vi.fn(() => response({ data: [space] }));
    render(<AdminView />);

    expect(await screen.findByText("House Renovation")).toBeInTheDocument();
    expect(screen.getByText("3 expenses")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /open house renovation/i }),
    );
    expect(routerMocks.push).toHaveBeenCalledWith(
      `/admin/expense-spaces?space=${spaceId}&tab=expenses`,
    );
  });

  it("opens public shares in a dialog from the overview and closes with Escape", async () => {
    global.fetch = vi.fn((url) =>
      String(url).endsWith("/shares")
        ? response({ data: [] })
        : response({ data: [space] }),
    );
    render(<AdminView />);
    const button = await screen.findByRole("button", {
      name: /public shares/i,
    });
    expect(
      screen.queryByRole("dialog", { name: /public shares/i }),
    ).not.toBeInTheDocument();
    expect(global.fetch).not.toHaveBeenCalledWith(
      "/api/expense-spaces/shares",
      expect.anything(),
    );
    button.focus();
    fireEvent.click(button);
    expect(
      await screen.findByRole("dialog", { name: /public shares/i }),
    ).toBeInTheDocument();
    expect(await screen.findByText(/no public links yet/i)).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: /public shares/i }),
      ).not.toBeInTheDocument(),
    );
    expect(button).toHaveFocus();
  });

  it("recovers from an unknown selected space without a broken workspace", async () => {
    navigationState.searchParams = new URLSearchParams(
      "space=507f1f77bcf86cd799439099&tab=expenses",
    );
    global.fetch = vi.fn((url) => {
      if (String(url).includes("507f1f77bcf86cd799439099")) {
        return response(
          { success: false, error: "Expense space not found" },
          false,
          404,
        );
      }
      return response({ data: [space] });
    });

    render(<AdminView />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /expense space not found/i,
    );
    expect(routerMocks.replace).toHaveBeenCalledWith("/admin/expense-spaces");
  });

  it("keeps archived workspaces readable and disables expense mutations", async () => {
    navigationState.searchParams = new URLSearchParams(
      `space=${spaceId}&tab=expenses`,
    );
    const archived = {
      ...space,
      payload: { ...space.payload, status: "archived" },
      entry_count: 3,
    };
    global.fetch = vi.fn((url) =>
      String(url).endsWith(`/${spaceId}`)
        ? response({ data: archived })
        : String(url).includes("/entries")
          ? response({
              data: {
                entries: [],
                page: 1,
                pageSize: 50,
                total: 0,
                totalPages: 0,
                facets: {
                  paid_to: [],
                  descriptions: [],
                  tags: [],
                  payment_methods: [],
                },
              },
            })
          : response({ data: [archived] }),
    );

    render(<AdminView />);

    expect(
      await screen.findByText(/archived space is read-only/i),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: /add expense/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /bulk edit/i })).toBeDisabled();
  });

  it("opens a prefilled add-expense form when an expense is duplicated", async () => {
    navigationState.searchParams = new URLSearchParams(
      `space=${spaceId}&tab=expenses`,
    );
    global.fetch = vi.fn((url) =>
      String(url).endsWith(`/${spaceId}`)
        ? response({ data: { ...space, entry_count: 1 } })
        : String(url).includes("/entries")
          ? response({
              data: {
                entries: [
                  {
                    _id: "507f1f77bcf86cd799439012",
                    module_type: "expense_space_entry",
                    is_public: false,
                    created_at: "2026-08-18T00:00:00.000Z",
                    updated_at: "2026-08-18T00:00:00.000Z",
                    payload: {
                      space_id: spaceId,
                      amount: 34000,
                      currency: "INR",
                      date: "2025-09-25",
                      description: "Halsina Mara",
                      notes: "Delivery included",
                      paid_to: "Mill",
                      category_id: categoryId,
                      payment_method: "Cash",
                      tags: ["renovation"],
                    },
                  },
                ],
                page: 1,
                pageSize: 50,
                total: 1,
                totalPages: 1,
                facets: {
                  paid_to: ["Mill"],
                  descriptions: ["Halsina Mara"],
                  tags: ["renovation"],
                  payment_methods: ["Cash"],
                },
              },
            })
          : response({ data: [space] }),
    );
    render(<AdminView />);

    expect(await screen.findByText("Delivery included")).toBeVisible();
    fireEvent.click(
      await screen.findByRole("button", { name: /duplicate halsina mara/i }),
    );

    expect(screen.getByRole("dialog")).toHaveTextContent(/duplicate expense/i);
    expect(screen.getByLabelText(/amount/i)).toHaveValue(34000);
    expect(screen.getByLabelText(/description/i)).toHaveValue("Halsina Mara");
  });

  it("views multiple receipts from an expense action and navigates between them", async () => {
    navigationState.searchParams = new URLSearchParams(
      `space=${spaceId}&tab=expenses`,
    );
    global.fetch = vi.fn((url) =>
      String(url).endsWith(`/${spaceId}`)
        ? response({ data: { ...space, entry_count: 1 } })
        : String(url).includes("/entries")
          ? response({
              data: {
                entries: [
                  {
                    _id: "507f1f77bcf86cd799439012",
                    module_type: "expense_space_entry",
                    is_public: false,
                    created_at: "2026-08-18T00:00:00.000Z",
                    updated_at: "2026-08-18T00:00:00.000Z",
                    payload: {
                      space_key: space.payload.space_key,
                      amount: 34000,
                      currency: "INR",
                      date: "2025-09-25",
                      description: "Halsina Mara",
                      paid_to: "Mill",
                      category_id: categoryId,
                      tags: [],
                      receipts: [
                        {
                          filename: "invoice.pdf",
                          content_type: "application/pdf",
                          data: "YQ==",
                          size: 1,
                        },
                        {
                          filename: "delivery-note.pdf",
                          content_type: "application/pdf",
                          data: "Yg==",
                          size: 1,
                        },
                      ],
                    },
                  },
                ],
                page: 1,
                pageSize: 50,
                total: 1,
                totalPages: 1,
                facets: {
                  paid_to: ["Mill"],
                  descriptions: ["Halsina Mara"],
                  tags: [],
                  payment_methods: [],
                },
              },
            })
          : response({ data: [space] }),
    );

    render(<AdminView />);

    fireEvent.click(
      await screen.findByRole("button", {
        name: /view receipts for halsina mara/i,
      }),
    );

    expect(screen.getByRole("dialog")).toHaveTextContent("invoice.pdf");
    expect(screen.getByText("1 of 2")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /next receipt/i }));

    expect(screen.getByRole("dialog")).toHaveTextContent("delivery-note.pdf");
    expect(screen.getByText("2 of 2")).toBeInTheDocument();
  });

  it("writes tab navigation to the URL", async () => {
    navigationState.searchParams = new URLSearchParams(
      `space=${spaceId}&tab=expenses`,
    );
    global.fetch = vi.fn((url) =>
      String(url).endsWith(`/${spaceId}`)
        ? response({ data: { ...space, entry_count: 3 } })
        : String(url).includes("/entries")
          ? response({
              data: {
                entries: [],
                page: 1,
                pageSize: 50,
                total: 0,
                totalPages: 0,
                facets: {
                  paid_to: [],
                  descriptions: [],
                  tags: [],
                  payment_methods: [],
                },
              },
            })
          : response({ data: [space] }),
    );
    render(<AdminView />);

    fireEvent.click(await screen.findByRole("tab", { name: "Analytics" }));
    expect(routerMocks.push).toHaveBeenCalledWith(
      `/admin/expense-spaces?space=${spaceId}&tab=analytics`,
    );
  });

  it("places Docs before Analytics in the expense space navigation", async () => {
    navigationState.searchParams = new URLSearchParams(
      `space=${spaceId}&tab=expenses`,
    );
    global.fetch = vi.fn((url) =>
      String(url).endsWith(`/${spaceId}`)
        ? response({ data: { ...space, entry_count: 3 } })
        : String(url).includes("/entries")
          ? response({
              data: {
                entries: [],
                page: 1,
                pageSize: 50,
                total: 0,
                totalPages: 0,
                facets: {
                  paid_to: [],
                  descriptions: [],
                  tags: [],
                  payment_methods: [],
                },
              },
            })
          : response({ data: [space] }),
    );
    render(<AdminView />);
    const tabs = await screen.findAllByRole("tab");
    const labels = tabs.map((tab) => tab.textContent?.trim());
    expect(labels).toEqual(
      expect.arrayContaining(["Expenses", "Docs", "Analytics", "Settings"]),
    );
    expect(labels.indexOf("Docs")).toBeLessThan(labels.indexOf("Analytics"));
  });

  it("shows an accessible settings skeleton while the tab navigation is pending", async () => {
    navigationState.searchParams = new URLSearchParams(
      `space=${spaceId}&tab=expenses`,
    );
    global.fetch = vi.fn((url) =>
      String(url).endsWith(`/${spaceId}`)
        ? response({ data: { ...space, entry_count: 3 } })
        : String(url).includes("/entries")
          ? response({
              data: {
                entries: [],
                page: 1,
                pageSize: 50,
                total: 0,
                totalPages: 0,
                facets: {
                  paid_to: [],
                  descriptions: [],
                  tags: [],
                  payment_methods: [],
                },
              },
            })
          : response({ data: [space] }),
    );
    render(<AdminView />);

    fireEvent.click(await screen.findByRole("tab", { name: "Settings" }));

    expect(
      screen.getByRole("status", { name: /loading settings/i }),
    ).toHaveAttribute("aria-busy", "true");
  });

  it("shows a retryable API error instead of an empty state", async () => {
    global.fetch = vi.fn(() =>
      response({ success: false, error: "Database unavailable" }, false, 500),
    );
    render(<AdminView />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Database unavailable",
    );
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    await waitFor(() =>
      expect(
        vi
          .mocked(global.fetch)
          .mock.calls.filter(([url]) =>
            String(url).startsWith("/api/expense-spaces?"),
          ),
      ).toHaveLength(2),
    );
  });
});
