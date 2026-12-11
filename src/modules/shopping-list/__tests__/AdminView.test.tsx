import { render, screen, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import ShoppingListAdminView from "../AdminView";
import ShoppingListDetailView from "../components/ShoppingListDetailView";
import React from "react";

describe("ShoppingListAdminView", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    global.fetch = vi.fn().mockImplementation((url) => {
      if (url === "/api/system") {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: {} }),
        });
      }
      if (url.includes("/api/content")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: [] }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });
  });

  it("renders the Shopping List view with accessible controls", async () => {
    render(React.createElement(ShoppingListAdminView));
    await waitFor(
      () => {
        expect(screen.queryByText(/Loading/i)).toBeNull();
      },
      { timeout: 2000 },
    );

    expect(
      screen.getByRole("heading", { name: /Shopping List/i }),
    ).toBeDefined();
    expect(
      screen.getByRole("tablist", { name: /Shopping list views/i }),
    ).toBeDefined();
    expect(
      screen
        .getByRole("tab", { name: /active/i })
        .getAttribute("aria-selected"),
    ).toBe("true");
    expect(
      screen
        .getByRole("tab", { name: /completed/i })
        .getAttribute("aria-selected"),
    ).toBe("false");
    expect(
      screen.getByRole("textbox", { name: /Create a new shopping list/i }),
    ).toBeDefined();
    expect(
      screen.getByRole("textbox", { name: /Search shopping lists/i }),
    ).toBeDefined();
  });

  it("renders ShoppingListDetailView with accessible item controls", () => {
    render(
      React.createElement(ShoppingListDetailView, {
        list: {
          _id: "list-1",
          module_type: "shopping_list",
          is_public: false,
          created_at: "2026-12-11T00:00:00.000Z",
          updated_at: "2026-12-11T00:00:00.000Z",
          payload: {
            title: "Weekly Groceries",
            is_completed: false,
            items: [
              { id: "item-1", name: "Milk", purchased: false },
              { id: "item-2", name: "Bread", purchased: true },
            ],
          },
        },
        onBack: vi.fn(),
        onToggleComplete: vi.fn(),
        onDuplicate: vi.fn(),
        onDelete: vi.fn(),
        onAddItem: vi.fn(),
        onToggleItem: vi.fn(),
        onDeleteItem: vi.fn(),
        onClearPurchased: vi.fn(),
        suggestions: [],
      }),
    );

    expect(
      screen.getByRole("textbox", { name: /Add item to shopping list/i }),
    ).toBeDefined();
    expect(
      screen
        .getByRole("button", { name: /Mark Milk/i })
        .getAttribute("aria-pressed"),
    ).toBe("false");
    expect(
      screen
        .getByRole("button", { name: /Unmark Bread/i })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    expect(
      screen.getByRole("button", { name: /Delete Milk/i }).className,
    ).toContain("focus-visible:opacity-100");
  });
});
