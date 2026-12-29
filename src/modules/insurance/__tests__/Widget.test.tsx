import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import InsuranceWidget from "../Widget";

describe("InsuranceWidget", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders active policy count and next upcoming date", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          active: 2,
          next: { date: "2027-01-15", kind: "Premium" },
          overdue: false,
        },
      }),
    } as Response);

    render(<InsuranceWidget />);

    await waitFor(() => {
      expect(screen.getByText("2")).toBeInTheDocument();
      expect(screen.getByText("active policies")).toBeInTheDocument();
      expect(screen.getByText("Premium · 2027-01-15")).toBeInTheDocument();
    });
  });

  it("uses neutral highlight styling when there are no upcoming dates", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          active: 1,
          next: null,
          overdue: false,
        },
      }),
    } as Response);

    render(<InsuranceWidget />);

    const text = await screen.findByText("No upcoming dates");
    expect(screen.getByText("active policy")).toBeInTheDocument();
    expect(text.closest("div.rounded-xl")).toHaveClass("border-zinc-800");
    expect(text.closest("div.rounded-xl")).not.toHaveClass("border-accent/20");
  });

  it("renders warning highlight styling for overdue milestones", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          active: 2,
          next: { date: "2026-12-01", kind: "Renewal" },
          overdue: true,
        },
      }),
    } as Response);

    render(<InsuranceWidget />);

    const text = await screen.findByText("Renewal · 2026-12-01");
    expect(screen.getByText("Overdue")).toBeInTheDocument();
    expect(text.closest("div.rounded-xl")).toHaveClass("border-warning/15");
  });

  it("renders fallback state with hero stat when summary request fails", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ error: "Server error" }),
    } as Response);

    render(<InsuranceWidget />);

    await waitFor(() => {
      expect(screen.getByText("—")).toBeInTheDocument();
      expect(screen.getByText("summary unavailable")).toBeInTheDocument();
      expect(
        screen.getByText("Insurance summary unavailable"),
      ).toBeInTheDocument();
      expect(screen.getByText("Open Insurance to retry")).toBeInTheDocument();
    });
  });
});
