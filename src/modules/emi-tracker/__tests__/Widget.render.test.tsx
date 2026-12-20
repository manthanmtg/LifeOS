import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import EMITrackerWidget from "../Widget";

vi.mock("@/hooks/useModuleSettings", () => ({
  useModuleSettings: () => ({
    settings: {
      defaultCurrency: "INR",
      numberFormat: "indian",
      roundingDecimals: 2,
    },
    loading: false,
  }),
}));

describe("EMITrackerWidget render", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("shows a loading skeleton while the summary is pending", () => {
    global.fetch = vi.fn(() => new Promise<Response>(() => {}));
    render(<EMITrackerWidget />);

    expect(
      screen.getByRole("status", { name: /loading emi tracker widget/i }),
    ).toHaveAttribute("aria-busy", "true");
  });

  it("renders balance left, active loan count, and nearest due highlight", async () => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: {
            activeCount: 2,
            outstandingByCurrency: [{ currency: "INR", amount: 125000 }],
            nearest: { title: "Home Loan", due: tomorrow },
          },
        }),
    } as Response);

    render(<EMITrackerWidget />);

    expect(await screen.findByText("₹1,25,000")).toBeInTheDocument();
    expect(screen.getByText("balance left · 2 active")).toBeInTheDocument();
    expect(screen.getByText("Home Loan")).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledWith(
      "/api/widgets/summary?module_type=emi_loan&decimals=2&currency=INR&zone=" +
        encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("renders empty-state highlight when there are no active loans", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: {
            activeCount: 0,
            outstandingByCurrency: [],
            nearest: null,
          },
        }),
    } as Response);

    render(<EMITrackerWidget />);

    expect(await screen.findByText("No active loans")).toBeInTheDocument();
    expect(screen.getByText("balance left")).toBeInTheDocument();
  });

  it("surfaces API failures with an unavailable stat and retry hint", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      json: () => Promise.resolve({ error: "Internal Server Error" }),
    } as Response);

    render(<EMITrackerWidget />);

    expect(
      await screen.findByText("loans summary unavailable"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Unable to load loans summary"),
    ).toBeInTheDocument();
    expect(screen.getByText("Open EMI Tracker to retry")).toBeInTheDocument();
  });

  it("uses the responsive card link as the sole interactive target", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: {
            activeCount: 0,
            outstandingByCurrency: [],
            nearest: null,
          },
        }),
    } as Response);

    render(<EMITrackerWidget />);

    const link = await screen.findByRole("link", {
      name: /open emi tracker module/i,
    });
    expect(link).toHaveAttribute("href", "/admin/emi-tracker");
    expect(link.querySelector("button, input, select, textarea")).toBeNull();
    expect(link.firstElementChild).toHaveClass("h-full");
    expect(link.firstElementChild).not.toHaveClass("overflow-hidden");
    expect((link.firstElementChild as HTMLElement).style.maxHeight).toBe("");
  });
});
