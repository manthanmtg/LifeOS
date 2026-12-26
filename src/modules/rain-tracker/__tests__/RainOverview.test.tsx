import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RainOverview } from "../components/RainOverview";
import { buildRainOverview } from "../utils";

// Resolve next/dynamic loaders directly via React.lazy so the test exercises
// the real RainTrendChart without Next's timing-sensitive lazy wrapper.
vi.mock("next/dynamic", async () => {
  const React = await import("react");

  return {
    default: (
      loader: () => Promise<
        React.ComponentType<unknown> | { default: React.ComponentType<unknown> }
      >,
      options?: { loading?: () => React.ReactNode },
    ) => {
      const Lazy = React.lazy(async () => {
        const mod = await loader();
        return typeof mod === "function" ? { default: mod } : mod;
      });

      const MockDynamic = (props: Record<string, unknown>) => (
        <React.Suspense fallback={options?.loading?.() ?? null}>
          <Lazy {...props} />
        </React.Suspense>
      );
      MockDynamic.displayName = "MockDynamic";
      return MockDynamic;
    },
  };
});

describe("RainOverview", () => {
  it("keeps the trend visible while secondary statistics start collapsed", async () => {
    const overview = buildRainOverview(
      [],
      null,
      "mm",
      new Date("2026-08-20T00:00:00.000Z"),
    );
    render(<RainOverview {...overview} displayUnit="mm" chartType="bar" />);

    expect(
      await screen.findByRole("heading", { name: "Monthly rainfall" }),
    ).toBeVisible();
    expect(screen.getByText("Last 30 days")).toBeVisible();
    expect(screen.getByText("Largest reading")).not.toBeVisible();
    expect(
      screen.getByText("Rainfall statistics").closest("details"),
    ).not.toHaveAttribute("open");
  });

  it("keeps empty months distinct from zero and switches calendar years", async () => {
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
    const year = await screen.findByRole("combobox", { name: "Chart year" });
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
