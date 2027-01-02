import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import WhiteboardCard from "../WhiteboardCard";
import type { Board } from "../library";

const board: Board = {
  preview: [],
  count: 0,
  _id: "board-1",
  module_type: "whiteboard_note",
  is_public: false,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-02T00:00:00.000Z",
  payload: {
    name: "Architecture Sketch",
    description: "System map",
    tags: ["planning"],
    is_favorite: false,
    color_label: "none",
  },
};

function renderCard(
  overrides: Partial<React.ComponentProps<typeof WhiteboardCard>> = {},
) {
  const props: React.ComponentProps<typeof WhiteboardCard> = {
    board,
    now: Date.now(),
    openBoard: vi.fn(),
    actions: {
      busy: false,
      edit: vi.fn(),
      favorite: vi.fn(),
      color: vi.fn(),
      duplicate: vi.fn(),
      visibility: vi.fn(),
      remove: vi.fn(),
    },
    ...overrides,
  };

  render(<WhiteboardCard {...props} />);
  return props;
}

describe("WhiteboardCard", () => {
  it("uses separate semantic controls for opening and card actions", () => {
    const props = renderCard();

    const openButton = screen.getByRole("button", {
      name: "Open Architecture Sketch",
    });
    fireEvent.click(openButton);
    expect(props.openBoard).toHaveBeenCalledWith(board);

    const article = screen.getByRole("article");
    expect(article.querySelector("button button")).toBeNull();
    expect(screen.getByRole("button", { name: "Favorite board" })).toHaveClass(
      "min-h-11",
      "min-w-11",
    );
  });

  it("opens the color picker on click and exposes its selected state", () => {
    const props = renderCard();
    const trigger = screen.getByRole("button", { name: /color label/i });

    expect(trigger).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(trigger);
    expect(
      screen.getByRole("button", { name: /color label/i }),
    ).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(screen.getByRole("radio", { name: "Blue" }));
    expect(props.actions?.color).toHaveBeenCalledWith(board, "blue");
    expect(
      screen.getByRole("button", { name: /color label/i }),
    ).toHaveAttribute("aria-expanded", "false");
  });

  it("always exposes board actions and opens the edit dialog from the menu", () => {
    const props = renderCard();
    expect(screen.getByLabelText("Board actions")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /more actions/i }));
    fireEvent.click(screen.getByRole("button", { name: "Edit details" }));
    expect(props.actions?.edit).toHaveBeenCalledWith(board);
  });

  it("keeps a 44px minimum touch target for opening boards in compact view", () => {
    renderCard({ compact: true, actions: undefined });
    expect(
      screen.getByRole("button", { name: "Open Architecture Sketch" }),
    ).toHaveClass("min-h-11");
  });
});
