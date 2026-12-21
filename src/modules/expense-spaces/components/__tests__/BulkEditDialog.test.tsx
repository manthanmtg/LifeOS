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
  (description): BulkExpenseEntry => ({
    _id: description,
    updated_at: space.updated_at,
    payload: {
      amount: 10,
      date: "2026-01-02",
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
    change("Category, row 1", "travel");
    expect(screen.getByLabelText("Subcategory, row 1")).toHaveValue("");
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
