import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Person } from "../../types";
import PersonProfile from "../PersonProfile";

vi.mock("@/modules/lending/PersonLoans", () => ({
  default: () => null,
}));

vi.mock("../PersonDocuments", () => ({
  default: () => null,
}));

function makePerson(overrides: Partial<Person["payload"]> = {}): Person {
  return {
    _id: "p1",
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    payload: {
      name: "Alex Rivera",
      relationship: "friend",
      interests: [],
      tags: [],
      social_links: [],
      interactions: [],
      is_favorite: false,
      documents: [],
      ...overrides,
    },
  };
}

describe("PersonProfile", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("exposes accessible labels on profile header actions and handles missing interactions", () => {
    const person = makePerson();
    // Simulate a legacy document missing the interactions array at runtime
    delete (person.payload as { interactions?: unknown }).interactions;

    render(
      <PersonProfile
        person={person}
        onBack={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onToggleFavorite={vi.fn()}
        onLogInteraction={vi.fn()}
        onUpdateInteractions={vi.fn()}
        onUpdateDocuments={vi.fn()}
      />,
    );

    const favButton = screen.getByRole("button", {
      name: "Add Alex Rivera to inner circle",
    });
    expect(favButton.getAttribute("aria-pressed")).toBe("false");
    expect(
      screen.getByRole("button", { name: "Edit Alex Rivera" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Delete Alex Rivera" }),
    ).toBeTruthy();
    expect(screen.getByText("No moments yet")).toBeTruthy();
  });

  it("edits the exact interaction when duplicate moments exist", async () => {
    const onUpdateInteractions = vi.fn().mockResolvedValue(undefined);
    const person = makePerson({
      interactions: [
        { date: "2026-12-01", type: "call", note: "Same note" },
        { date: "2026-12-01", type: "call", note: "Same note" },
      ],
    });

    render(
      <PersonProfile
        person={person}
        onBack={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onToggleFavorite={vi.fn()}
        onLogInteraction={vi.fn()}
        onUpdateInteractions={onUpdateInteractions}
        onUpdateDocuments={vi.fn()}
      />,
    );

    const editButtons = screen.getAllByRole("button", { name: "Edit moment" });
    expect(editButtons).toHaveLength(2);
    fireEvent.click(editButtons[1]);

    const noteInput = screen.getByPlaceholderText(
      "What happened? How did it go?",
    );
    fireEvent.change(noteInput, { target: { value: "Second call updated" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() =>
      expect(onUpdateInteractions).toHaveBeenCalledWith([
        { date: "2026-12-01", type: "call", note: "Same note" },
        { date: "2026-12-01", type: "call", note: "Second call updated" },
      ]),
    );
  });
});
