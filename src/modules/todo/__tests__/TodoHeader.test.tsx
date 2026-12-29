import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import TodoHeader from "../components/TodoHeader";
import React from "react";

describe("TodoHeader", () => {
  const renderHeader = (
    props: Partial<React.ComponentProps<typeof TodoHeader>> = {},
  ) =>
    render(
      React.createElement(TodoHeader, {
        onAddTodo: vi.fn(),
        onOpenInsights: vi.fn(),
        viewMode: "list",
        onViewModeChange: vi.fn(),
        ...props,
      }),
    );

  it("keeps the portal breadcrumb as a normal link", () => {
    renderHeader();

    expect(
      screen.getByRole("navigation", { name: /task breadcrumbs/i }),
    ).toBeInTheDocument();

    const portalLink = screen.getByRole("link", {
      name: /back to admin portal/i,
    });

    expect(portalLink).toHaveAttribute("href", "/admin");
  });

  it("keeps the view mode, insights, and new task actions available", () => {
    const onAddTodo = vi.fn();
    const onOpenInsights = vi.fn();
    const onViewModeChange = vi.fn();

    renderHeader({ onAddTodo, onOpenInsights, onViewModeChange });

    fireEvent.click(screen.getByRole("button", { name: /insights/i }));
    fireEvent.click(screen.getByRole("button", { name: /grid view/i }));
    fireEvent.click(screen.getByRole("button", { name: /new task/i }));

    expect(onOpenInsights).toHaveBeenCalledTimes(1);
    expect(onViewModeChange).toHaveBeenCalledWith("grid");
    expect(onAddTodo).toHaveBeenCalledTimes(1);
  });

  it("gives the view mode toggle group and add button explicit accessible names", () => {
    renderHeader();

    expect(
      screen.getByRole("group", { name: /task view/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /new task/i })).toHaveAttribute(
      "aria-label",
      "New task",
    );
  });
});
