import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import LedgerFilters, { type LedgerQuery } from "../LedgerFilters";

const categories = [
  { id: "cat-1", name: "Materials", is_active: true, subcategories: [] },
];

describe("LedgerFilters accessibility", () => {
  it("associates the expanded filter panel with its toggle button and labels active counts", () => {
    const update = vi.fn();
    const reset = vi.fn();
    const filters: LedgerQuery = {
      sort: "date-desc",
      dateFrom: "2026-01-01",
      paymentMethod: "UPI",
    };

    const { container } = render(
      <LedgerFilters
        filters={filters}
        categories={categories}
        update={update}
        reset={reset}
      >
        <label>
          Notes
          <input type="checkbox" />
        </label>
      </LedgerFilters>,
    );

    const searchButton = screen.getByRole("button", { name: "Search" });
    expect(searchButton).toHaveAttribute("type", "submit");
    expect(searchButton).toHaveClass("focus-visible:ring-2");

    const toggle = screen.getByRole("button", { name: /filters 2 active/i });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).not.toHaveAttribute("aria-controls");
    expect(toggle).toHaveClass("focus-visible:ring-2");

    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const controlsId = toggle.getAttribute("aria-controls");
    expect(controlsId).toBeTruthy();
    const panel = container.querySelector(`[id="${controlsId}"]`);
    expect(panel).toBeInTheDocument();
    expect(panel).toContainElement(screen.getByLabelText("From date"));
    expect(panel).toContainElement(screen.getByLabelText("To date"));
    expect(panel).toContainElement(screen.getByLabelText("Payment method"));

    const resetButton = screen.getByRole("button", { name: /reset filters/i });
    expect(resetButton).toHaveClass("focus-visible:ring-2");
    fireEvent.click(resetButton);
    expect(reset).toHaveBeenCalledTimes(1);

    for (const svg of container.querySelectorAll("svg")) {
      expect(svg).toHaveAttribute("aria-hidden", "true");
    }
  });
});
