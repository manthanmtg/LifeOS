import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ExpenseForm from "../ExpenseForm";
import type { Expense, ExpenseSettings } from "../types";

const settings: ExpenseSettings = {
  categories: [{ name: "Food", subcategories: [] }],
  defaultCurrency: "USD",
  defaultAccount: "UPI",
  monthlyBudget: 0,
  categoryBudgets: {},
  numberFormat: "western",
  theme: "calm",
  monthStartDay: 1,
};

const autoPostedEntry: Expense = {
  _id: "entry-1",
  payload: {
    amount: 15,
    currency: "EUR",
    description: "Netflix",
    account: "Bank Transfer",
    category: "Subscriptions",
    date: "2026-11-01T00:00:00.000Z",
    type: "expense",
    is_recurring: true,
    recurring_source_id: "template-42",
  },
  created_at: "2026-11-01T00:00:00.000Z",
};

describe("ExpenseForm editing", () => {
  it("preserves recurring_source_id when editing an auto-posted entry", async () => {
    const onSave = vi.fn().mockResolvedValue(true);
    render(
      <ExpenseForm
        expenses={[autoPostedEntry]}
        settings={settings}
        editingId="entry-1"
        onClose={vi.fn()}
        onSave={onSave}
      />,
    );

    fireEvent.change(screen.getByLabelText("Amount"), {
      target: { value: "18" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Update Entry" }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    const payload = onSave.mock.calls[0][0];
    expect(payload.amount).toBe(18);
    expect(payload.currency).toBe(autoPostedEntry.payload.currency);
    expect(payload.recurring_source_id).toBe("template-42");
    expect(payload.is_recurring).toBe(true);
  });

  it("does not attach provenance to fresh entries", async () => {
    const onSave = vi.fn().mockResolvedValue(true);
    render(
      <ExpenseForm
        expenses={[autoPostedEntry]}
        settings={settings}
        editingId={null}
        onClose={vi.fn()}
        onSave={onSave}
      />,
    );

    fireEvent.change(screen.getByLabelText("Amount"), {
      target: { value: "5" },
    });
    fireEvent.change(screen.getByLabelText("Description"), {
      target: { value: "Snacks" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Entry" }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0][0].recurring_source_id).toBeUndefined();
  });

  it("shows the auto-posted banner only for provenance entries", () => {
    const { unmount } = render(
      <ExpenseForm
        expenses={[autoPostedEntry]}
        settings={settings}
        editingId="entry-1"
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    );
    expect(screen.getByText(/Posted by a schedule/)).toBeInTheDocument();
    unmount();

    render(
      <ExpenseForm
        expenses={[autoPostedEntry]}
        settings={settings}
        editingId={null}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    );
    expect(screen.queryByText(/Posted by a schedule/)).not.toBeInTheDocument();
  });
});
