import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import TodoCard from "../components/TodoCard";
import type { TodoDocument } from "../types";

const sampleTodo: TodoDocument = {
  _id: "todo-1",
  module_type: "todo",
  is_public: false,
  created_at: "2026-08-28T00:00:00.000Z",
  updated_at: "2026-08-28T00:00:00.000Z",
  payload: {
    title: "Ship mobile fix",
    priority: "high",
    completed: false,
  },
};

describe("TodoCard", () => {
  it.each(["list", "grid"] as const)(
    "keeps edit and delete actions visible with 44px mobile touch targets in %s view",
    (viewMode) => {
      const onEdit = vi.fn();
      const onDelete = vi.fn();
      const onToggle = vi.fn();

      render(
        <TodoCard
          todo={sampleTodo}
          viewMode={viewMode}
          onToggle={onToggle}
          onEdit={onEdit}
          onDelete={onDelete}
        />,
      );

      const toggleBtn = screen.getByRole("button", {
        name: "Mark Ship mobile fix as complete",
      });
      const editBtn = screen.getByRole("button", {
        name: "Edit Ship mobile fix",
      });
      const deleteBtn = screen.getByRole("button", {
        name: "Delete Ship mobile fix",
      });

      expect(toggleBtn).toHaveAttribute("aria-pressed", "false");
      for (const btn of [editBtn, deleteBtn]) {
        expect(btn).toHaveClass("opacity-100", "min-h-11", "min-w-11");
        expect(btn).toHaveClass("sm:opacity-0", "sm:group-hover:opacity-100");
        expect(btn).not.toHaveClass("opacity-0");
      }

      fireEvent.click(toggleBtn);
      fireEvent.click(editBtn);
      fireEvent.click(deleteBtn);

      expect(onToggle).toHaveBeenCalledWith(sampleTodo);
      expect(onEdit).toHaveBeenCalledWith(sampleTodo);
      expect(onDelete).toHaveBeenCalledWith("todo-1");
    },
  );
});
