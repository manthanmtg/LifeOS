import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import ShoppingListAdminView from "../AdminView";
import ShoppingListDetailView from "../components/ShoppingListDetailView";
import React from "react";

describe("ShoppingListAdminView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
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

  it("renders a container-query loading skeleton while lists are fetching", async () => {
    let resolveLists!: (response: Response) => void;
    vi.mocked(fetch).mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          resolveLists = resolve;
        }),
    );

    render(<ShoppingListAdminView />);
    const status = screen.getByRole("status", {
      name: "Loading shopping lists",
    });
    expect(status.getAttribute("aria-busy")).toBe("true");
    expect(status.className).toContain("@xl:grid-cols-2");
    expect(status.className).toContain("@4xl:grid-cols-3");

    resolveLists(Response.json({ data: [] }));
    await screen.findByText("No active lists yet");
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
    expect(screen.getByRole("button", { name: "New list" })).toBeDefined();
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
        isSaving: false,
        onEditItem: vi.fn(),
        onRename: vi.fn(),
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
    expect(screen.getByRole("button", { name: /Delete Milk/i })).toBeDefined();
  });
  it("keeps templates off the overview and creates a blank list without choosing one", async () => {
    render(<ShoppingListAdminView />);
    await screen.findByText("No active lists yet");
    expect(screen.queryByText(/Start from a template/)).toBeNull();
    const tap = (name: string | RegExp) =>
      fireEvent.click(screen.getByRole("button", { name }));
    tap("New list");
    const input = () =>
      screen.getByRole("textbox", { name: "List name" }) as HTMLInputElement;
    fireEvent.change(input(), { target: { value: "Saturday" } });
    tap(/Weekly groceries/);
    expect(input().value).toBe("Saturday");
    tap("Back to new list");
    expect(input().value).toBe("Saturday");
    vi.mocked(fetch).mockImplementationOnce(async (_, init) =>
      Response.json({
        data: { _id: "blank", ...JSON.parse(String(init?.body)) },
      }),
    );
    tap("Create list");
    await screen.findByRole("heading", { name: "Saturday" });
    const body = JSON.parse(String(vi.mocked(fetch).mock.calls[1][1]?.body));
    expect(body.payload).toMatchObject({ title: "Saturday", items: [] });
    tap("Back to shopping lists");
    expect(screen.queryByText(/Start from a template/)).toBeNull();
    expect(screen.getByRole("button", { name: "Saturday" })).toBeDefined();
  });

  it("only creates the selected template items and supports multi-line additions", async () => {
    const fetchMock = vi.mocked(fetch);
    render(<ShoppingListAdminView />);
    await screen.findByText("No active lists yet");
    fireEvent.click(screen.getByRole("button", { name: "New list" }));
    fireEvent.click(
      await screen.findByRole("button", { name: /Weekly groceries/ }),
    );
    const dialog = () => within(screen.getByRole("dialog"));
    fireEvent.click(dialog().getByRole("checkbox", { name: "Milk" }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fetchMock.mockImplementationOnce(async (_, init) =>
      Response.json({
        data: { _id: "new", ...JSON.parse(String(init?.body)) },
      }),
    );
    fireEvent.click(dialog().getByRole("button", { name: "Create list" }));
    const input = await screen.findByRole("textbox", {
      name: "Add item to shopping list",
    });
    expect(screen.queryByRole("button", { name: "Mark Milk" })).toBeNull();
    expect(screen.getByRole("button", { name: "Mark Eggs" })).toBeDefined();
    fireEvent.change(input, { target: { value: "Milk 2 L\n3 green apples" } });
    fireEvent.click(screen.getByRole("button", { name: "Add 2" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    const { payload } = JSON.parse(String(fetchMock.mock.calls[2][1]?.body));
    expect(payload.items.slice(-2)).toMatchObject([
      { name: "Milk", quantity: "2", unit: "L" },
      { name: "green apples", quantity: "3" },
    ]);
  });

  it("serializes rapid check-offs and keeps a later change when the first fails", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValueOnce(
      Response.json({
        data: [
          {
            _id: "abc",
            payload: {
              title: "Market",
              is_completed: false,
              items: [
                { name: "Rice", id: "1", purchased: false },
                { name: "Eggs", id: "2", purchased: false },
              ],
            },
          },
        ],
      }),
    );
    render(<ShoppingListAdminView />);
    fireEvent.click(await screen.findByRole("button", { name: "Market" }));
    let resolve!: (response: Response) => void;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((r) => {
          resolve = r;
        }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Mark Rice" }));
    fireEvent.click(screen.getByRole("button", { name: "Mark Eggs" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(screen.getByRole("button", { name: "Unmark Eggs" })).toBeDefined();
    resolve(new Response(null, { status: 500 }));
    expect(
      await screen.findByRole("button", { name: "Mark Rice" }),
    ).toBeDefined();
    expect(screen.getByRole("button", { name: "Unmark Eggs" })).toBeDefined();
    const { payload } = JSON.parse(String(fetchMock.mock.calls[2][1]?.body));
    expect(payload.items).toMatchObject([
      { purchased: false },
      { purchased: true },
    ]);
    expect(screen.getByRole("alert").textContent).toMatch(/save changes/);
  });
  it("supports mobile filtering, undo, item editing and a persistent add draft", async () => {
    const original = window.matchMedia;
    const media = original("(width < 64rem)");
    vi.stubGlobal("matchMedia", (query: string) => ({
      ...media,
      matches: query === "(width < 64rem)",
    }));
    try {
      vi.mocked(fetch).mockResolvedValueOnce(
        Response.json({
          data: [
            {
              _id: "mobile",
              payload: {
                title: "Pantry",
                is_completed: false,
                items: [
                  { id: "a", name: "Apples", purchased: false },
                  { id: "b", name: "Rice", purchased: false },
                ],
              },
            },
          ],
        }),
      );
      render(<ShoppingListAdminView />);
      const tap = (name: string | RegExp) =>
        fireEvent.click(screen.getByRole("button", { name }));
      fireEvent.click(await screen.findByRole("button", { name: "Pantry" }));
      expect(
        screen.queryByRole("button", { name: "Delete Apples" }),
      ).toBeNull();
      tap("Find item");
      fireEvent.change(screen.getByRole("searchbox"), {
        target: { value: "apple" },
      });
      expect(screen.queryByRole("button", { name: "Mark Rice" })).toBeNull();
      tap("Mark Apples");
      tap(/Purchased 1/);
      expect(
        screen.getByRole("button", { name: "Unmark Apples" }),
      ).toBeDefined();
      tap(/Undo Apples/);
      tap(/To buy 1/);
      tap("Close item search");
      tap("Edit Apples");
      expect(
        screen.getByRole("button", { name: "Delete Apples" }),
      ).toBeDefined();
      tap("Cancel");
      tap("Add items");
      const input = () =>
        screen.getByRole("textbox", {
          name: "Add item to shopping list",
        }) as HTMLTextAreaElement;
      fireEvent.change(input(), { target: { value: "Milk 2 L" } });
      tap("Done");
      tap("Add items");
      expect(input().value).toBe("Milk 2 L");
      tap("Add");
      tap("Done");
      expect(screen.getByRole("button", { name: "Mark Milk" })).toBeDefined();
      await waitFor(() => expect(vi.mocked(fetch)).toHaveBeenCalledTimes(4));
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
