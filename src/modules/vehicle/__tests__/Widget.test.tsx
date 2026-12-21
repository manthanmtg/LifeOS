import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import VehicleWidget from "../Widget";

describe("VehicleWidget", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("shows a compact status for an up-to-date vehicle", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      json: async () => ({
        data: {
          total: 1,
          alertCount: 0,
          latestService: null,
          fuelCostThisMonth: 0,
        },
      }),
    });

    render(<VehicleWidget />);

    expect(await screen.findByText("vehicle tracked")).toBeInTheDocument();
    expect(
      screen.queryByText(/fuel logs|service logs/i),
    ).not.toBeInTheDocument();
    expect(screen.getByText("All vehicles are up to date")).toBeInTheDocument();
  });

  it("uses plural label when multiple vehicles are tracked", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      json: async () => ({
        data: {
          total: 2,
          alertCount: 0,
          latestService: null,
          fuelCostThisMonth: 0,
        },
      }),
    });

    render(<VehicleWidget />);

    expect(await screen.findByText("vehicles tracked")).toBeInTheDocument();
  });
});
