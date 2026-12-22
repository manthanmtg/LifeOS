import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import WishlistAdminView from "../AdminView";

const MOCK_SETTINGS = {
  defaultCurrency: "USD",
  numberFormat: "western" as const,
  categories: ["General", "Tech", "Gifts"],
};

vi.mock("@/hooks/useModuleSettings", () => ({
  useModuleSettings: () => ({
    settings: MOCK_SETTINGS,
    updateSettings: vi.fn().mockResolvedValue(true),
    saving: false,
  }),
}));

const LISTS = [
  {
    _id: "list-1",
    created_at: "2026-12-01T00:00:00.000Z",
    payload: {
      title: "Desk Setup",
      occasion: "Office",
      budget: 1000,
      currency: "USD",
      is_archived: false,
    },
  },
  {
    _id: "list-2",
    created_at: "2026-12-02T00:00:00.000Z",
    payload: {
      title: "Birthday",
      currency: "USD",
      is_archived: false,
    },
  },
];

const ITEMS = [
  {
    _id: "item-1",
    created_at: "2026-12-01T10:00:00.000Z",
    payload: {
      list_id: "list-1",
      title: "Split Keyboard",
      status: "wanted",
      priority: "must_have",
      category: "Tech",
      price: 280,
      currency: "USD",
      tags: ["ergonomic"],
    },
  },
  {
    _id: "item-2",
    created_at: "2026-12-02T10:00:00.000Z",
    payload: {
      list_id: "list-2",
      title: "Coffee Grinder",
      status: "wanted",
      priority: "high",
      category: "Gifts",
      price: 120,
      currency: "USD",
      tags: [],
    },
  },
];

describe("WishlistAdminView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    global.fetch = vi
      .fn()
      .mockImplementation(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("module_type=wishlist_list")) {
          return {
            ok: true,
            json: async () => ({ data: LISTS }),
          } as Response;
        }
        if (url.includes("module_type=wishlist_item")) {
          return {
            ok: true,
            json: async () => ({ data: ITEMS }),
          } as Response;
        }
        return {
          ok: true,
          json: async () => ({ data: { _id: "new-id" } }),
        } as Response;
      });
  });

  it("loads wishlists and items and switches between lists", async () => {
    render(<WishlistAdminView />);

    await waitFor(() => {
      expect(screen.getByText("Split Keyboard")).toBeInTheDocument();
      expect(screen.getByText("Coffee Grinder")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("tab", { name: /Desk Setup/i }));

    expect(screen.getByText("Split Keyboard")).toBeInTheDocument();
    expect(screen.queryByText("Coffee Grinder")).not.toBeInTheDocument();
  });

  it("opens New List and Add Wish modals and submits payloads", async () => {
    render(<WishlistAdminView />);

    await waitFor(() => {
      expect(screen.getByText("Split Keyboard")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /New List/i }));
    fireEvent.change(screen.getByLabelText(/List Name/i), {
      target: { value: "Japan Trip" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Create List/i }));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "/api/content",
        expect.objectContaining({
          method: "POST",
          body: expect.stringContaining('"module_type":"wishlist_list"'),
        }),
      );
    });

    fireEvent.click(screen.getAllByRole("button", { name: /Add Wish/i })[0]);
    const details = screen.getByRole("button", { name: /More details/i });
    expect(details).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(details);
    expect(details).toHaveAttribute("aria-expanded", "true");
    expect(
      document.getElementById(details.getAttribute("aria-controls")!),
    ).toContainElement(screen.getByLabelText(/Target \/ Deal Price/i));
    fireEvent.click(details);
    expect(details).toHaveAttribute("aria-expanded", "false");
    fireEvent.change(screen.getByLabelText(/^Title/i), {
      target: { value: "Travel Tripod" },
    });
    fireEvent.click(
      within(
        screen.getByRole("dialog", { name: /Add wishlist item/i }),
      ).getByRole("button", { name: /^Add Wish$/i }),
    );

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "/api/content",
        expect.objectContaining({
          method: "POST",
          body: expect.stringContaining('"module_type":"wishlist_item"'),
        }),
      );
    });
  });

  it("lets users clear active filters from the empty state without losing the selected list", async () => {
    render(<WishlistAdminView />);

    await waitFor(() => {
      expect(screen.getByText("Split Keyboard")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("tab", { name: /Desk Setup/i }));
    fireEvent.change(screen.getByLabelText(/Search wishlist items/i), {
      target: { value: "no-match-query" },
    });

    expect(
      screen.getByText("No wishes match the current filters"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Clear filters/i }));

    expect(screen.getByText("Split Keyboard")).toBeInTheDocument();
    expect(screen.queryByText("Coffee Grinder")).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Search wishlist items/i)).toHaveValue("");
  });

  it("shows a recoverable error banner when loading fails", async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error("Network error"));
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    render(<WishlistAdminView />);

    await waitFor(() => {
      expect(
        screen.getByText("Couldn't load your wishlists. Please try again."),
      ).toBeInTheDocument();
    });
    consoleSpy.mockRestore();
  });
});
