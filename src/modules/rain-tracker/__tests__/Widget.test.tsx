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
});
