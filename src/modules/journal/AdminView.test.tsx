import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminView from "./AdminView";
import { newEntry } from "./library";

const sampleEntries = [
  {
    _id: "entry-1",
    created_at: "2026-03-01T10:00:00.000Z",
    hasPhoto: false,
    payload: {
      ...newEntry("2026-03-01"),
      title: "Morning coffee",
      body: "Quiet walk before starting work.",
      kind: "Daily" as const,
      mood: "Good" as const,
      tags: ["routine"],
      starred: true,
    },
  },
];

describe("Journal AdminView accessibility", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ data: sampleEntries }),
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("associates toggle controls with panels, labels active filter counts, and announces result counts", async () => {
    const { container } = render(<AdminView />);

    await waitFor(() =>
      expect(screen.getByText("Morning coffee")).toBeInTheDocument(),
    );

    const viewGroup = screen.getByRole("group", { name: "Entry view" });
    expect(
      within(viewGroup).getByRole("button", { name: /all entries/i }),
    ).toBeInTheDocument();
    expect(
      within(viewGroup).getByRole("button", { name: /starred/i }),
    ).toBeInTheDocument();

    const calendarToggle = screen.getByRole("button", { name: "Calendar" });
    expect(calendarToggle).toHaveAttribute(
      "aria-controls",
      "journal-calendar-panel",
    );
    expect(
      container.querySelector("#journal-calendar-panel"),
    ).toBeInTheDocument();

    const searchInput = screen.getByRole("searchbox", {
      name: "Search journal",
    });
    const searchIcon = searchInput.parentElement?.querySelector("svg");
    expect(searchIcon).toHaveAttribute("aria-hidden", "true");

    const filtersToggle = screen.getByRole("button", { name: "Filters" });
    expect(filtersToggle).toHaveAttribute("aria-expanded", "false");
    expect(filtersToggle).not.toHaveAttribute("aria-controls");

    fireEvent.click(filtersToggle);
    expect(filtersToggle).toHaveAttribute("aria-expanded", "true");
    expect(filtersToggle).toHaveAttribute(
      "aria-controls",
      "journal-filters-panel",
    );

    const panel = container.querySelector("#journal-filters-panel");
    expect(panel).toBeInTheDocument();
    const kindSelect = screen.getByLabelText("Filter by kind");
    expect(panel).toContainElement(kindSelect);

    fireEvent.change(kindSelect, { target: { value: "Daily" } });
    expect(
      screen.getByRole("button", { name: "Filters (1 active)" }),
    ).toBeInTheDocument();
    expect(screen.getByText("1 entry")).toHaveAttribute("role", "status");
  });
});
