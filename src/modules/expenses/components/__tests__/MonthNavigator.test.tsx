import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import MonthNavigator from "../MonthNavigator";

describe("MonthNavigator", () => {
  it("associates each picker with its own labels when rendered twice", () => {
    render(
      <>
        <MonthNavigator period={{ year: 2025, month: 0 }} onChange={vi.fn()} />
        <MonthNavigator period={{ year: 2026, month: 1 }} onChange={vi.fn()} />
      </>,
    );

    for (const label of ["Month", "Year"]) {
      const controls = screen.getAllByLabelText(label);
      expect(controls).toHaveLength(2);
      expect(controls[0].id).not.toBe(controls[1].id);
    }
  });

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

  it("includes out-of-range period years in the year select in sorted order", () => {
    render(
      <MonthNavigator period={{ year: 2015, month: 0 }} onChange={vi.fn()} />,
    );

    const yearSelect = screen.getByLabelText("Year") as HTMLSelectElement;
    expect(yearSelect.value).toBe("2015");
    const optionYears = Array.from(yearSelect.options).map((o) =>
      Number(o.value),
    );
    expect(optionYears[0]).toBe(2015);
    expect(optionYears).toEqual([...optionYears].sort((a, b) => a - b));
  });

  it("navigates across year boundaries and jumps back to today", () => {
    const onChange = vi.fn();
    render(
      <MonthNavigator period={{ year: 2020, month: 0 }} onChange={onChange} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Previous month" }));
    expect(onChange).toHaveBeenCalledWith({ year: 2019, month: 11 });

    fireEvent.click(screen.getByRole("button", { name: "Today" }));
    const now = new Date();
    expect(onChange).toHaveBeenCalledWith({
      year: now.getFullYear(),
      month: now.getMonth(),
    });
  });
});
