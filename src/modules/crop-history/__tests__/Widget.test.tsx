import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import CropHistoryWidget from "../Widget";

describe("CropHistoryWidget", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    { ok: false, json: () => Promise.resolve({}) },
    { ok: true, json: () => Promise.resolve({}) },
  ])(
    "shows an unavailable summary instead of an empty state",
    async (response) => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
      render(<CropHistoryWidget />);
      expect(
        await screen.findByText("Unable to load crop summary"),
      ).toBeInTheDocument();
      expect(screen.getByText("—")).toBeInTheDocument();
      expect(screen.getByText("crop summary unavailable")).toBeInTheDocument();
      expect(screen.queryByText("No records yet")).not.toBeInTheDocument();
    },
  );

  it("shows an empty state when no records exist", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            data: {
              bestCropName: "",
              latestRevenue: 0,
              prevRevenue: 0,
              latestPeriod: "",
              prevPeriod: "",
              totalCrops: 0,
              totalPeriods: 0,
            },
          }),
      }),
    );
    render(<CropHistoryWidget />);
    expect(await screen.findByText("No records yet")).toBeInTheDocument();
  });

  it("shows latest revenue and trend when summary data is available", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            data: {
              bestCropName: "Wheat",
              latestRevenue: 120000,
              prevRevenue: 100000,
              latestPeriod: "2026",
              prevPeriod: "2025",
              totalCrops: 2,
              totalPeriods: 3,
            },
          }),
      }),
    );
    render(<CropHistoryWidget />);
    expect(await screen.findByText("+20.0% revenue trend")).toBeInTheDocument();
    expect(screen.getByText("Wheat · 2026")).toBeInTheDocument();
    expect(
      screen.getByText("2 crops · 3 periods · vs 2025"),
    ).toBeInTheDocument();
  });
});
