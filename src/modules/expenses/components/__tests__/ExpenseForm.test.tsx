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
  timezone: "UTC",
  trackIncome: true,
  trackBudgets: true,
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
    expect(payload.category).toBe("Subscriptions");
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

describe("ExpenseForm date & time", () => {
  it("hydrates the datetime-local input from the stored instant", () => {
    render(
      <ExpenseForm
        expenses={[autoPostedEntry]}
        settings={settings}
        editingId="entry-1"
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    );
    const input = screen.getByLabelText("Date & time") as HTMLInputElement;
    expect(input.type).toBe("datetime-local");
    expect(input.value).toBe("2026-11-01T00:00");
  });

  it("converts the entered wall-clock time to a UTC instant (settings timezone)", async () => {
    const onSave = vi.fn().mockResolvedValue(true);
    const istSettings: ExpenseSettings = {
      ...settings,
      timezone: "Asia/Kolkata",
    };
    render(
      <ExpenseForm
        expenses={[]}
        settings={istSettings}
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
    fireEvent.change(screen.getByLabelText("Date & time"), {
      target: { value: "2026-05-01T14:30" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Entry" }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    // 14:30 IST == 09:00 UTC
    expect(onSave.mock.calls[0][0].date).toBe("2026-05-01T09:00:00.000Z");
  });
});

describe("ExpenseForm income tracking toggle", () => {
  it("hides the income/expense toggle when income tracking is disabled", () => {
    render(
      <ExpenseForm
        expenses={[]}
        settings={{ ...settings, trackIncome: false }}
        editingId={null}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    );
    expect(
      screen.queryByRole("button", { name: "Income" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Expense" }),
    ).not.toBeInTheDocument();
  });

  it("forces new entries to type=expense when income tracking is disabled", async () => {
    const onSave = vi.fn().mockResolvedValue(true);
    render(
      <ExpenseForm
        expenses={[autoPostedEntry]}
        settings={{ ...settings, trackIncome: false }}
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
    expect(onSave.mock.calls[0][0].type).toBe("expense");
  });
});
