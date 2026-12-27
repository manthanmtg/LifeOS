import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import WishlistWidget from "../Widget";

vi.mock("@/hooks/useModuleSettings", () => ({
  useModuleSettings: () => ({
    settings: {
      defaultCurrency: "USD",
      numberFormat: "western",
      categories: ["General"],
    },
  }),
}));

describe("WishlistWidget", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders summary metrics and top priority wish", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          listCount: 2,
          activeCount: 5,
          mustHaveCount: 2,
          purchasedCount: 3,
          topPriority: {
            title: "Split Keyboard",
            price: 280,
            currency: "USD",
            priority: "must_have",
            listTitle: "Desk Setup",
          },
        },
      }),
    } as Response);

    render(<WishlistWidget />);

    await waitFor(() => {
      expect(screen.getByText("5")).toBeInTheDocument();
      expect(screen.getByText("Split Keyboard")).toBeInTheDocument();
      expect(screen.getByText("active wishes")).toBeInTheDocument();
    });
    expect(global.fetch).toHaveBeenCalledWith(
      "/api/widgets/summary?module_type=wishlist_list",
      expect.any(Object),
    );
  });

  it("renders fallback state when summary request fails", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ error: "Server error" }),
    } as Response);

    render(<WishlistWidget />);

    await waitFor(() => {
      expect(screen.getByText("—")).toBeInTheDocument();
      expect(screen.getByText("summary unavailable")).toBeInTheDocument();
      expect(
        screen.getByText("Wishlist summary unavailable"),
      ).toBeInTheDocument();
    });
  });
});
