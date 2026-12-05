import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import QuickAddBar from "../QuickAddBar";
import type { ExpenseSettings } from "../types";

const settings: ExpenseSettings = {
  categories: [
    { name: "Food", subcategories: [] },
    { name: "Other", subcategories: [] },
  ],
  defaultCurrency: "USD",
  defaultAccount: "UPI",
  monthlyBudget: 0,
  categoryBudgets: {},
  numberFormat: "western",
  theme: "calm",
  monthStartDay: 1,
  timezone: "",
  trackIncome: true,
  trackBudgets: true,
};

function renderBar(onQuickAdd: ReturnType<typeof vi.fn>) {
  return render(
    <QuickAddBar
      settings={settings}
      onQuickAdd={onQuickAdd as unknown as (input: unknown) => Promise<boolean>}
      onOpenForm={vi.fn()}
    />,
  );
}

describe("QuickAddBar", () => {
  it("submits a well-formed quick-add payload", async () => {
    const onQuickAdd = vi.fn().mockResolvedValue(true);
    renderBar(onQuickAdd);

    fireEvent.change(screen.getByLabelText("Amount"), {
      target: { value: "24.5" },
    });
    fireEvent.change(screen.getByLabelText("Description"), {
      target: { value: "Movie tickets" },
    });
    fireEvent.change(screen.getByLabelText("Category"), {
      target: { value: "Other" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));

    await waitFor(() => expect(onQuickAdd).toHaveBeenCalledTimes(1));
    expect(onQuickAdd).toHaveBeenCalledWith({
      amount: 24.5,
      description: "Movie tickets",
      category: "Other",
      type: "expense",
    });
  });

  it("supports income quick adds", async () => {
    const onQuickAdd = vi.fn().mockResolvedValue(true);
    renderBar(onQuickAdd);

    fireEvent.click(screen.getByRole("button", { name: "Quick add income" }));
    fireEvent.change(screen.getByLabelText("Amount"), {
      target: { value: "500" },
    });
    fireEvent.change(screen.getByLabelText("Description"), {
      target: { value: "Refund" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));

    await waitFor(() => expect(onQuickAdd).toHaveBeenCalled());
    expect(onQuickAdd.mock.calls[0][0].type).toBe("income");
  });

  it("hides the income toggle when income tracking is disabled", () => {
    const onQuickAdd = vi.fn().mockResolvedValue(true);
    render(
      <QuickAddBar
        settings={{ ...settings, trackIncome: false }}
        onQuickAdd={
          onQuickAdd as unknown as (input: unknown) => Promise<boolean>
        }
        onOpenForm={vi.fn()}
      />,
    );

    expect(
      screen.queryByRole("button", { name: "Quick add income" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Quick add expense" }),
    ).toBeInTheDocument();
  });

  it("shows validation errors without calling onQuickAdd", async () => {
    const onQuickAdd = vi.fn();
    renderBar(onQuickAdd);

    fireEvent.click(screen.getByRole("button", { name: "Add" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Enter a valid amount",
    );
    expect(onQuickAdd).not.toHaveBeenCalled();
  });
});
