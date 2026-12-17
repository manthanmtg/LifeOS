import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RainOverview } from "../components/RainOverview";
import { buildRainOverview } from "../utils";

describe("RainOverview", () => {
  it("keeps the trend visible while secondary statistics start collapsed", () => {
    const overview = buildRainOverview(
      [],
      null,
      "mm",
      new Date("2026-08-20T00:00:00.000Z"),
    );
    render(<RainOverview {...overview} displayUnit="mm" chartType="bar" />);

    expect(
      screen.getByRole("heading", { name: "Monthly rainfall" }),
    ).toBeVisible();
    expect(screen.getByText("Last 30 days")).toBeVisible();
    expect(screen.getByText("Largest reading")).not.toBeVisible();
    expect(
      screen.getByText("Rainfall statistics").closest("details"),
    ).not.toHaveAttribute("open");
  });

  it("keeps empty months distinct from zero and switches calendar years", () => {
    const entries = [
      "2025-12-14",
      "2026-01-15",
      "2026-03-16",
      "2026-03-17",
    ].map((date, i) => ({
      _id: String(i),
      created_at: date,
      payload: {
        area_id: "home",
        rainfall_amount: [8, 0, 12, 4][i],
        rainfall_unit: "mm" as const,
        date,
      },
    }));
    const overview = buildRainOverview(entries, "home", "mm");
    render(<RainOverview {...overview} displayUnit="mm" chartType="bar" />);
    const year = screen.getByRole("combobox", { name: "Chart year" });
    expect(year).toHaveValue("2026");
    const months = within(
      screen.getByRole("list", { name: "Monthly totals for 2026" }),
    ).getAllByRole("listitem");
    expect(months).toHaveLength(12);
    expect(months[0]).toHaveTextContent("Jan 0 mm");
    expect(months[1]).toHaveTextContent("Feb No readings");
    expect(months[2]).toHaveTextContent("Mar 16 mm");
    fireEvent.change(year, { target: { value: "2025" } });
    expect(
      screen.getByRole("list", { name: "Monthly totals for 2025" }),
    ).toHaveTextContent("Dec 8 mm");
    expect(screen.getByText("Latest reading").parentElement).toHaveTextContent(
      "4 mm",
    );
  });
});
