import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import TodoToolbar from "../components/TodoToolbar";

describe("TodoToolbar", () => {
  it("keeps mobile-safe font sizing on the sort control to avoid iOS zoom", () => {
    const onSortChange = vi.fn();

    render(
      <TodoToolbar
        searchQuery=""
        onSearchChange={vi.fn()}
        sortBy="due_date"
        onSortChange={onSortChange}
        done={false}
      />,
    );

    const sortSelect = screen.getByRole("combobox", { name: /sort tasks/i });
    expect(sortSelect).toHaveClass("text-base", "sm:text-sm");

    fireEvent.change(sortSelect, { target: { value: "priority" } });
    expect(onSortChange).toHaveBeenCalledWith("priority");
  });
});
