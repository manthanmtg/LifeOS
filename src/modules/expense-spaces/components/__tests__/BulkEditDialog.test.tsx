import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { expenseSpacesApi } from "../../api";
import type { BulkExpenseEntry, ExpenseSpaceDocument } from "../../types";
import BulkEditDialog from "../BulkEditDialog";

const space: ExpenseSpaceDocument = {
  _id: "space",
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
  module_type: "expense_space",
  is_public: false,
  payload: {
    space_key: "key",
    name: "Trip",
    currency: "USD",
    number_format: "western",
    status: "active",
    categories: [
      {
        id: "food",
        name: "Food",
        is_active: true,
        subcategories: [{ id: "cafe", name: "Cafe", is_active: true }],
      },
      { id: "travel", name: "Travel", is_active: true, subcategories: [] },
    ],
  },
};

const entries = ["Breakfast", "Lunch", "Dinner"].map(
  (description, index): BulkExpenseEntry => ({
    _id: description,
    updated_at: space.updated_at,
    payload: {
      amount: 10,
      date: `2026-01-0${3 - index}`,
      description,
      paid_to: "Cafe",
      tags: ["Trip"],
      category_id: "food",
      subcategory_id: "cafe",
      receipts: [],
    },
  }),
);

function change(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

async function open() {
  const onClose = vi.fn();
  vi.spyOn(expenseSpacesApi, "bulkEntries").mockResolvedValue(entries);
  render(<BulkEditDialog space={space} onClose={onClose} />);
  expect(screen.getByLabelText("Loading all expenses")).toBeInTheDocument();
  await screen.findByLabelText("Amount, row 1");
  return onClose;
}

describe("Bulk edit", () => {
  afterEach(() => vi.restoreAllMocks());

  it("validates hidden edits, supports undo and guards against discarding drafts", async () => {
    const onClose = await open();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    change("Amount, row 2", "-10");
    expect(screen.getByRole("alert")).toHaveTextContent("greater than zero");
    change("Find an expense", "Dinner");
    expect(screen.getByText("Save changes")).toBeDisabled();
    fireEvent.click(screen.getByText("Fix 1 invalid row"));
    expect(screen.getByLabelText("Amount, row 2")).toHaveValue(-10);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(confirm).toHaveBeenCalledOnce();
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText("Undo row 2"));
    expect(screen.getByText("Save changes")).toBeDisabled();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledWith(false);
  });

  it("saves changed rows across searches and retries only the failed row", async () => {
    const onClose = await open();
    const save = vi
      .spyOn(expenseSpacesApi, "saveBulkEntry")
      .mockResolvedValueOnce(entries[0])
      .mockRejectedValueOnce(new Error("Try again later"))
      .mockResolvedValueOnce(entries[2]);
    fireEvent.click(screen.getByLabelText("Category, row 1"));
    fireEvent.click(screen.getByRole("option", { name: "Travel" }));
    expect(screen.getByLabelText("Subcategory, row 1")).toHaveTextContent(
      "None",
    );
    change("Find an expense", "dinner");
    fireEvent.click(screen.getByLabelText("Details for row 3"));
    change("Notes, row 3", "Updated");
    change("Tags, row 3", "Dinner,  trip");
    fireEvent.click(screen.getByText("Save changes"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Try again later",
    );
    expect(save).toHaveBeenNthCalledWith(
      1,
      "space",
      "Breakfast",
      expect.objectContaining({
        category_id: "travel",
        subcategory_id: undefined,
        bulk_edit: {
          expected_updated_at: space.updated_at,
          remove_receipts: [],
        },
      }),
    );
    expect(save).toHaveBeenNthCalledWith(
      2,
      "space",
      "Dinner",
      expect.objectContaining({ notes: "Updated", tags: ["Dinner", "trip"] }),
    );
    expect(screen.getByLabelText("Notes, row 3")).toHaveValue("Updated");
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Save changes"));
    await waitFor(() => expect(onClose).toHaveBeenCalledWith(true));
    expect(save).toHaveBeenCalledTimes(3);
    expect(save.mock.calls[2]).toEqual(save.mock.calls[1]);
  });

  it("suggests descriptions from filtered-out rows and saves the keyboard selection", async () => {
    const onClose = await open();
    const save = vi
      .spyOn(expenseSpacesApi, "saveBulkEntry")
      .mockResolvedValue(entries[2]);
    change("Find an expense", "Dinner");
    const input = screen.getByLabelText("Description, row 3");
    change("Description, row 3", "brkfst");
    expect(screen.getByRole("option", { name: "Breakfast" })).toBeVisible();
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(input).toHaveValue("Breakfast");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Save changes"));
    await waitFor(() => expect(onClose).toHaveBeenCalledWith(true));
    expect(save).toHaveBeenCalledExactlyOnceWith(
      "space",
      "Dinner",
      expect.objectContaining({ description: "Breakfast" }),
    );
  });

  it("dismisses suggestions without discarding text and supports click selection and undo", async () => {
    const onClose = await open();
    const input = screen.getByLabelText("Description, row 1");
    change("Description, row 1", "lnch");
    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(input).toHaveValue("lnch");
    change("Description, row 1", "Custom meal");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    fireEvent.blur(input);
    expect(input).toHaveValue("Custom meal");
    change("Description, row 1", "dnnr");
    fireEvent.click(screen.getByRole("option", { name: "Dinner" }));
    expect(input).toHaveValue("Dinner");
    fireEvent.click(screen.getByLabelText("Undo row 1"));
    expect(input).toHaveValue("Breakfast");
  });

  it("reverses dates without moving drafts to another expense", async () => {
    await open();
    const dates = () =>
      screen
        .getAllByLabelText(/^Date, row/)
        .map((input) => (input as HTMLInputElement).value);
    change("Amount, row 3", "23");
    fireEvent.click(screen.getByLabelText("Sort by date, oldest first"));
    expect(dates()).toEqual(["2026-01-01", "2026-01-02", "2026-01-03"]);
    expect(screen.getAllByLabelText(/^Amount, row/)[0]).toHaveValue(23);
    change("Date, row 3", "2026-01-04");
    expect(dates()[0]).toBe("2026-01-04");
    fireEvent.click(screen.getByLabelText("Sort by date, newest first"));
    expect(dates()).toEqual(["2026-01-04", "2026-01-03", "2026-01-02"]);
    expect(screen.getAllByLabelText(/^Amount, row/)[0]).toHaveValue(23);
    fireEvent.click(screen.getByLabelText("Undo row 3"));
    expect(screen.getByText("Save changes")).toBeDisabled();
  });

  function choose(label: string, name: string) {
    fireEvent.click(screen.getByLabelText(label));
    const input = screen.getByRole("combobox", { name: /Search or create/ });
    fireEvent.change(input, { target: { value: name } });
    fireEvent.keyDown(input, { key: "Enter" });
  }

  it("creates and reuses a category and child, saving them once before retrying expenses", async () => {
    const onClose = await open();
    const update = vi
      .spyOn(expenseSpacesApi, "update")
      .mockImplementation(async (_, input) => ({
        ...space,
        payload: { ...space.payload, categories: input.categories },
        updated_at: "2026-01-05T00:00:00.000Z",
        entry_count: 3,
      }));
    const save = vi
      .spyOn(expenseSpacesApi, "saveBulkEntry")
      .mockRejectedValueOnce(new Error("Row failed"))
      .mockResolvedValueOnce(entries[0])
      .mockResolvedValueOnce(entries[1]);
    choose("Category, row 1", "  Building   work ");
    choose("Subcategory, row 1", "Tiles");
    choose("Category, row 2", "building work");
    choose("Subcategory, row 2", "TILES");
    expect(screen.getByLabelText("Subcategory, row 2")).toHaveTextContent(
      "Tiles",
    );
    fireEvent.click(screen.getByLabelText("Sort by date, oldest first"));
    expect(update).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Save changes"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Row failed");
    expect(screen.getByLabelText("Description, row 2")).toHaveValue("Lunch");
    const { categories, expected_updated_at } = update.mock.calls[0][1];
    expect(expected_updated_at).toBe(space.updated_at);
    expect(categories).toHaveLength(3);
    expect(categories[2]).toMatchObject({
      name: "Building work",
      subcategories: [{ name: "Tiles" }],
    });
    for (const [, , input] of save.mock.calls) {
      expect(input.category_id).toBe(categories[2].id);
      expect(input.subcategory_id).toBe(categories[2].subcategories[0].id);
    }
    fireEvent.click(screen.getByText("Save changes"));
    await waitFor(() => expect(onClose).toHaveBeenCalledWith(true));
    expect(update).toHaveBeenCalledOnce();
    expect(save).toHaveBeenCalledTimes(3);
  });

  it("cancels searches, ignores undone additions and keeps drafts if the space update fails", async () => {
    const onClose = await open();
    const update = vi
      .spyOn(expenseSpacesApi, "update")
      .mockRejectedValue(new Error("Space changed"));
    const save = vi.spyOn(expenseSpacesApi, "saveBulkEntry");
    fireEvent.click(screen.getByLabelText("Category, row 1"));
    fireEvent.keyDown(
      screen.getByRole("combobox", { name: /Search or create/ }),
      { key: "Escape" },
    );
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    choose("Category, row 1", "Unused");
    fireEvent.click(screen.getByLabelText("Undo row 1"));
    choose("Subcategory, row 2", "Bakery");
    fireEvent.click(screen.getByText("Save changes"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Space changed");
    expect(update.mock.calls[0][1].categories).toHaveLength(2);
    expect(save).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Subcategory, row 2")).toHaveTextContent(
      "Bakery",
    );
    expect(screen.getByText("Save changes")).toBeEnabled();
  });

  it("recovers from a load error and handles empty spaces", async () => {
    vi.spyOn(expenseSpacesApi, "bulkEntries")
      .mockRejectedValueOnce(new Error("Offline"))
      .mockResolvedValueOnce([]);
    render(<BulkEditDialog space={space} onClose={vi.fn()} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Offline");
    fireEvent.click(screen.getByText("Try again"));
    expect(
      await screen.findByText("No expenses in this space yet."),
    ).toBeVisible();
  });
});
