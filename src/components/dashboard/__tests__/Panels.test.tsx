import { it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { Panel, Spend } from "../Panels";
import type { Spending } from "@/lib/dashboard/spending";

const spending: Spending = {
  period: {
    from: "2026-04-01",
    to: "2026-04-15",
    days: 15,
    previous: { from: "2026-03-01", to: "2026-03-15" },
  },
  zone: "UTC",
  asOf: "2026-04-15T12:00:00.000Z",
  step: 1,
  totalThisMonth: 1200,
  trend: 33,
  topCategory: ["Food", 700],
  isMonth: true,
  currencies: [
    {
      currency: "USD",
      total: 1200,
      series: [400, 800, 1200],
      previous: [300, 600, 900],
      trend: 33,
      baseline: 900,
      count: 2,
      categories: [
        ["Food", 700],
        ["Travel", 500],
      ],
    },
  ],
};

it("names Panel sections from their headings", () => {
  render(
    <Panel title="Activity review">
      <p>Summary</p>
    </Panel>,
  );
  expect(
    screen.getByRole("region", { name: "Activity review" }),
  ).toBeInTheDocument();
});

it("exposes budget progressbar semantics and wires top categories aria-controls", () => {
  render(<Spend data={spending} budget={1000} preferred="USD" />);

  expect(screen.getByRole("region", { name: "Spending" })).toBeInTheDocument();

  const bar = screen.getByRole("progressbar", { name: "Monthly budget used" });
  expect(bar).toHaveAttribute("aria-valuemin", "0");
  expect(bar).toHaveAttribute("aria-valuemax", "100");
  expect(bar).toHaveAttribute("aria-valuenow", "100");
  expect(bar).toHaveAttribute("aria-valuetext", "120% of monthly budget used");

  const toggle = screen.getByRole("button", { name: "Show top categories" });
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  const controlsId = toggle.getAttribute("aria-controls");
  expect(controlsId).toBeTruthy();

  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute("aria-expanded", "true");
  const region = document.getElementById(controlsId!);
  expect(region).toContainElement(screen.getByText("Food"));
  expect(region).toContainElement(screen.getByText("Travel"));
});
