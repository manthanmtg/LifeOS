import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import MonthNavigator from "../MonthNavigator";

describe("MonthNavigator", () => {
  it("omits the refresh button when onRefresh is not provided", () => {
    render(
      <MonthNavigator period={{ year: 2026, month: 10 }} onChange={vi.fn()} />,
    );
    expect(
      screen.queryByRole("button", { name: /refresh/i }),
    ).not.toBeInTheDocument();
  });

  it("renders a refresh icon button beside the month picker and triggers onRefresh", () => {
    const onRefresh = vi.fn();
    render(
      <MonthNavigator
        period={{ year: 2026, month: 10 }}
        onChange={vi.fn()}
        onRefresh={onRefresh}
      />,
    );

    const refreshBtn = screen.getByRole("button", { name: "Refresh expenses" });
    expect(refreshBtn).toBeEnabled();
    fireEvent.click(refreshBtn);
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it("disables the refresh button while refreshing", () => {
    render(
      <MonthNavigator
        period={{ year: 2026, month: 10 }}
        onChange={vi.fn()}
        onRefresh={vi.fn()}
        refreshing
      />,
    );

    const refreshBtn = screen.getByRole("button", {
      name: "Refreshing expenses",
    });
    expect(refreshBtn).toBeDisabled();
    expect(refreshBtn.querySelector("svg")).toHaveClass("animate-spin");
  });
});
