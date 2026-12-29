import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WeightReading } from "../history";
import { WeightTrend } from "../WeightTrend";

function reading(id: string, date: string, weight_kg: number): WeightReading {
  return { id, date, weight_kg, source: "weigh_in" };
}

describe("WeightTrend", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-29T12:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("offers Log weight instead of Show all readings when only one logged day exists", () => {
    const addWeight = vi.fn();
    render(
      <WeightTrend
        readings={[reading("1", "2026-12-28", 74.5)]}
        addWeight={addWeight}
      />,
    );

    const thirtyDay = screen.getByRole("button", { name: "30D" });
    expect(thirtyDay).toHaveClass("min-h-11");

    fireEvent.click(thirtyDay);

    expect(
      screen.getByText("Log weight on another day to see a trend."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Show all readings" }),
    ).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Log weight" }));
    expect(addWeight).toHaveBeenCalledTimes(1);
  });

  it("offers Log weight when multiple readings share the same single day", () => {
    render(
      <WeightTrend
        readings={[
          reading("2", "2026-12-28", 74.8),
          reading("1", "2026-12-28", 74.5),
        ]}
        addWeight={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "30D" }));

    expect(
      screen.queryByRole("button", { name: "Show all readings" }),
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: "Log weight" }),
    ).toBeInTheDocument();
  });

  it("offers Show all readings when older days exist outside the selected range", () => {
    render(
      <WeightTrend
        readings={[
          reading("2", "2026-12-28", 74.5),
          reading("1", "2026-10-01", 76.0),
        ]}
        addWeight={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "30D" }));

    const showAll = screen.getByRole("button", { name: "Show all readings" });
    fireEvent.click(showAll);

    expect(
      screen.getByRole("img", {
        name: "Weight in kg, 76 to 74.5 over 2 logged days",
      }),
    ).toBeInTheDocument();
  });

  it("offers Show all readings when no readings fall inside the selected range", () => {
    render(
      <WeightTrend
        readings={[reading("1", "2026-08-01", 75.0)]}
        addWeight={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "30D" }));

    expect(screen.getByText("No readings in this period.")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Show all readings" }),
    ).toBeInTheDocument();
  });
});
