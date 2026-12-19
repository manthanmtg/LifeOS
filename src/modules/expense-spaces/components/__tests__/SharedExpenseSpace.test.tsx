import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import SharedExpenseSpace from "../SharedExpenseSpace";

const result = {
  space: {
    name: "Holiday",
    currency: "USD",
    number_format: "western",
    budget: { amount: 1000, cadence: "total" },
    categories: [{ id: "food", name: "Food", subcategories: [] }],
  },
  summary: { total: 20, month: 20, count: 1 },
  breakdown: [
    {
      category: "Food",
      categoryId: "food",
      currency: "USD",
      amount: 60,
      count: 3,
      subcategories: [
        { name: "Restaurants", amount: 40, count: 2 },
        { name: "No subcategory", amount: 20, count: 1 },
      ],
    },
  ],
  entries: [
    {
      id: "entry",
      description: "Lunch",
      notes: "Lunch with team\nReimbursed in full",
      paid_to: "Cafe",
      amount: 20,
      currency: "USD",
      category_id: "food",
      date: "2026-01-01",
      tags: [],
      receipts: [{ filename: "receipt.pdf", index: 0 }],
    },
  ],
  total: 1,
  page: 1,
  documents: [{ id: "doc", filename: "invoice.pdf", size: 100 }],
  documentTotal: 1,
  docsPage: 1,
};
afterEach(() => vi.unstubAllGlobals());
describe("shared expense space", () => {
  it("renders a read-only ledger and requests the selected category and search", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue({ ok: true, json: async () => result });
    vi.stubGlobal("fetch", fetcher);
    render(<SharedExpenseSpace token={"a".repeat(43)} />);
    expect(
      await screen.findByRole("heading", { name: "Holiday" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Budget")).toBeInTheDocument();
    expect(screen.getByText("Remaining")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /invoice.pdf/i })).toHaveAttribute(
      "href",
      expect.stringContaining("/attachment/document/doc"),
    );
    expect(
      screen.queryByRole("button", { name: /edit|delete|add expense/i }),
    ).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Category"), {
      target: { value: "food" },
    });
    fireEvent.change(screen.getByLabelText("Search expenses"), {
      target: { value: "Lunch" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() =>
      expect(fetcher.mock.calls.at(-1)?.[0]).toContain("category=food"),
    );
    expect(fetcher.mock.calls.at(-1)?.[0]).toContain("search=Lunch");
  });
  it("keeps multiline notes visible and resets filters and sorting", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue({ ok: true, json: async () => result });
    vi.stubGlobal("fetch", fetcher);
    render(<SharedExpenseSpace token="abcdef" />);
    const item = await screen.findByRole("article");
    expect(within(item).getByText("Notes")).toBeVisible();
    expect(within(item).getByText(/Reimbursed in full/).textContent).toBe(
      result.entries[0].notes,
    );
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    fireEvent.click(screen.getByLabelText("Only expenses with notes"));
    fireEvent.change(screen.getByLabelText("From date"), {
      target: { value: "2026-01-01" },
    });
    fireEvent.change(screen.getByLabelText("Sort expenses"), {
      target: { value: "amount-desc" },
    });
    const params = () =>
      new URL(fetcher.mock.calls.at(-1)?.[0], "https://example.org")
        .searchParams;
    await waitFor(() => expect(params().get("sort")).toBe("amount-desc"));
    expect(params().get("notes")).toBe("1");
    expect(params().get("date_from")).toBe("2026-01-01");
    fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));
    await waitFor(() => expect(params().get("sort")).toBe("date-desc"));
    expect(params().has("notes")).toBe(false);
    expect(params().has("date_from")).toBe(false);
  });
  it("shows monthly overspending based on this month's spend", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          ...result,
          summary: { ...result.summary, total: 300, month: 65 },
          space: {
            ...result.space,
            budget: { amount: 50, cadence: "monthly" },
          },
        }),
      }),
    );
    render(<SharedExpenseSpace token="abcdef" />);
    expect(await screen.findByText("Monthly budget")).toBeVisible();
    expect(screen.getByText("Over budget").parentElement).toHaveTextContent(
      "$15.00",
    );
    expect(screen.getByText("130% used")).toBeVisible();
  });
  it("filters the ledger from the whole-space breakdown", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue({ ok: true, json: async () => result });
    vi.stubGlobal("fetch", fetcher);
    render(<SharedExpenseSpace token="abcdef" />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Spending breakdown" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Food" }));
    await waitFor(() =>
      expect(fetcher.mock.calls.at(-1)?.[0]).toContain("category=food"),
    );
    expect(screen.getByLabelText("Category")).toHaveValue("food");
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });
  it("opens and closes the whole-space spending breakdown", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, json: async () => result }),
    );
    render(<SharedExpenseSpace token="abcdef" />);
    const button = await screen.findByRole("button", {
      name: "Spending breakdown",
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    button.focus();
    fireEvent.click(button);
    const dialog = screen.getByRole("dialog", { name: "Spending breakdown" });
    expect(
      within(dialog).getByRole("row", { name: /Food 3 \$60/ }),
    ).toBeVisible();
    expect(
      within(dialog).getByRole("row", { name: /Restaurants 2 \$40/ }),
    ).toBeVisible();
    expect(
      within(dialog).getByRole("row", { name: /No subcategory 1 \$20/ }),
    ).toBeVisible();
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(button).toHaveFocus();
  });
  it("hides budget and remaining when the space has no budget", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          ...result,
          space: { ...result.space, budget: undefined },
        }),
      }),
    );
    render(<SharedExpenseSpace token="abcdef" />);
    expect(await screen.findByText("Total spent")).toBeInTheDocument();
    expect(screen.queryByText("Budget")).not.toBeInTheDocument();
    expect(screen.queryByText("Remaining")).not.toBeInTheDocument();
    expect(
      screen.queryByText("No budget has been set"),
    ).not.toBeInTheDocument();
  });
  it("shows an unavailable message for a revoked link", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 404 }),
    );
    render(<SharedExpenseSpace token="invalid" />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "paused or deleted",
    );
  });
});
