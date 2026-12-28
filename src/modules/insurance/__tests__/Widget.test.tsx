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
