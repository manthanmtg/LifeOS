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
  useModuleSettings: (key: string) => ({
    loaded: true,
    settings:
      key === "notificationSettings"
        ? { enabled: true, timezone: "UTC", deliveryHour: 9 }
        : MOCK_SETTINGS,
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

    const desk = await screen.findByRole("button", { name: /^Desk Setup/ });
    expect(screen.queryByText("Split Keyboard")).not.toBeInTheDocument();
    expect(screen.getByText("Birthday")).toBeInTheDocument();
    fireEvent.click(desk);
    expect(screen.getByText("Split Keyboard")).toBeInTheDocument();
    expect(screen.queryByText("Coffee Grinder")).not.toBeInTheDocument();
  });

  it("opens New List and Add Wish modals and submits payloads", async () => {
    render(<WishlistAdminView />);

    await screen.findByText("Desk Setup");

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

    await screen.findByText("Desk Setup");

    fireEvent.click(screen.getByRole("button", { name: /^Desk Setup/i }));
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

  it("searches across lists, opens a wish and saves a reminder without losing fields", async () => {
    render(<WishlistAdminView />);
    const query = await screen.findByLabelText("Search wishlist items");
    fireEvent.change(query, { target: { value: "ergonomic" } });
    expect(screen.queryByText("Coffee Grinder")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Split Keyboard"));
    fireEvent.click(screen.getByRole("button", { name: "Remind me" }));
    fireEvent.change(screen.getByLabelText("Reminder date"), {
      target: { value: "2099-04-18" },
    });
    fireEvent.click(screen.getByText("Save reminder"));
    await waitFor(() =>
      expect(global.fetch).toHaveBeenCalledWith(
        "/api/content/item-1",
        expect.objectContaining({
          method: "PUT",
          body: JSON.stringify({
            payload: { ...ITEMS[0].payload, reminder_date: "2099-04-18" },
          }),
        }),
      ),
    );
    await screen.findByText("Reminder saved");
    const notificationsButton = screen.getByRole("button", {
      name: "Notifications",
    });
    expect(notificationsButton).toHaveAccessibleDescription(
      "Active reminders set",
    );
    fireEvent.click(notificationsButton);
    expect(screen.getByText("2099-04-18")).toBeInTheDocument();
  });

  it("names home sections and labels the insights dialog from its heading", async () => {
    render(<WishlistAdminView />);

    await screen.findByRole("region", { name: "My lists" });
    expect(
      screen.getByRole("region", { name: "Quick access" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Wishlist options" }));
    fireEvent.click(screen.getByRole("button", { name: "Insights" }));

    expect(
      await screen.findByRole("dialog", { name: "Insights · Wishlist" }),
    ).toBeInTheDocument();
  });
  it("remembers row view and preselects the open list for new wishes", async () => {
    render(<WishlistAdminView />);
    fireEvent.click(await screen.findByRole("button", { name: /^Birthday/ }));
    fireEvent.click(screen.getByLabelText("List view"));
    expect(localStorage.getItem("wishlist.view")).toBe("list");
    fireEvent.click(screen.getByText("Add wish"));
    expect(screen.getByLabelText("Wishlist")).toHaveValue("list-2");
    localStorage.removeItem("wishlist.view");
  });
  it("keeps folder customization in the list payload", async () => {
    render(<WishlistAdminView />);
    fireEvent.click(await screen.findByLabelText("Customize Birthday"));
    fireEvent.click(screen.getByLabelText("Heart"));
    fireEvent.click(screen.getByLabelText("success"));
    fireEvent.click(screen.getByText("Save List"));
    await waitFor(() =>
      expect(global.fetch).toHaveBeenCalledWith(
        "/api/content/list-2",
        expect.objectContaining({
          method: "PUT",
          body: expect.stringContaining('"icon":"Heart","color":"success"'),
        }),
      ),
    );
  });
  it("exposes accessible filter controls and status tab grouping", async () => {
    render(<WishlistAdminView />);

    fireEvent.click(await screen.findByRole("button", { name: /^Desk Setup/ }));

    const statusGroup = screen.getByRole("group", {
      name: "Filter by status",
    });
    expect(
      within(statusGroup).getByRole("button", { name: /^Wanted/ }),
    ).toHaveAttribute("aria-pressed", "true");

    const filterToggle = screen.getByRole("button", {
      name: "Filters and sorting",
    });
    expect(filterToggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(filterToggle);
    expect(filterToggle).toHaveAttribute("aria-expanded", "true");

    const panel = document.getElementById(
      filterToggle.getAttribute("aria-controls")!,
    );
    expect(panel).toContainElement(screen.getByLabelText("Filter by priority"));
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
