import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import QuickAddTodo from "../components/QuickAddTodo";
import React from "react";

describe("QuickAddTodo", () => {
  it("submits trimmed task titles", async () => {
    const onAdd = vi.fn().mockResolvedValue(undefined);

    render(React.createElement(QuickAddTodo, { onAdd, isSaving: false }));

    fireEvent.change(screen.getByLabelText(/task title/i), {
      target: { value: "  Call insurance  " },
    });
    fireEvent.click(screen.getByRole("button", { name: /add task/i }));

    await waitFor(() => {
      expect(onAdd).toHaveBeenCalledWith("Call insurance", "medium");
    });
  });

  it("keeps the submit action beside the input on narrow screens while stacking priority", () => {
    render(
      React.createElement(QuickAddTodo, { onAdd: vi.fn(), isSaving: false }),
    );

    const container = screen
      .getByLabelText(/task title/i)
      .closest(".relative")?.parentElement;
    expect(container).toHaveClass("grid", "sm:flex");
    expect(screen.getByRole("button", { name: /add task/i })).toHaveClass(
      "col-start-2",
      "row-start-1",
    );
    expect(
      screen.getByRole("group", { name: /set task priority/i }),
    ).toHaveClass("col-span-2", "w-full");
  });

  it("announces the saving state on the submit button", () => {
    render(
      React.createElement(QuickAddTodo, { onAdd: vi.fn(), isSaving: true }),
    );

    expect(screen.getByRole("button", { name: "Adding task" })).toBeDisabled();
  });
});
