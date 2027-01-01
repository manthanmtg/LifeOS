import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import RainTrackerWidget from "../Widget";

vi.mock("@/hooks/useModuleSettings", () => ({
  useModuleSettings: () => ({ settings: { defaultUnit: "mm" } }),
}));

describe("RainTrackerWidget", () => {
  beforeEach(() => vi.resetAllMocks());

  it.each([
    ["server error", () => Promise.resolve({ ok: false, status: 500 })],
    ["network error", () => Promise.reject(new Error("Offline"))],
    [
      "missing summary",
      () => Promise.resolve({ ok: true, json: () => Promise.resolve({}) }),
    ],
  ])("shows an unavailable state on %s", async (_label, fetchResult) => {
    global.fetch = vi.fn().mockImplementation(fetchResult);
    render(<RainTrackerWidget />);
    expect(
      await screen.findByText("Unable to load rainfall summary"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("No rainfall logged yet"),
    ).not.toBeInTheDocument();
  });

  it("retains the empty state for a successful empty summary", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: {
            last7Mm: 0,
            last30Mm: 0,
            rainyDays: 0,
            latestEntryDate: null,
          },
        }),
    });
    render(<RainTrackerWidget />);
    expect(
      await screen.findByText("No rainfall logged yet"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Unable to load rainfall summary"),
    ).not.toBeInTheDocument();
  });

  it("clarifies 30-day rainfall and total rainy days in the populated summary", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: {
            last7Mm: 12.5,
            last30Mm: 40,
            totalMm: 120,
            rainyDays: 14,
            latestEntryDate: "2026-12-20T12:00:00.000Z",
          },
        }),
    });
    render(<RainTrackerWidget />);
    expect(await screen.findByText("12.5 mm")).toBeInTheDocument();
    expect(
      screen.getByText("40 mm in 30 days • 14 rainy days total"),
    ).toBeInTheDocument();
  });
});
