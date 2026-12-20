import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import WhiteboardAdminView from "../AdminView";

vi.mock("next/dynamic", () => ({
  default: () => {
    const MockDynamic = () => <div data-testid="mock-excalidraw" />;
    return MockDynamic;
  },
}));

const whiteboard = {
  _id: "board-1",
  module_type: "whiteboard_note",
  is_public: false,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-02T00:00:00.000Z",
  payload: {
    name: "Architecture Sketch",
    description: "",
    tags: ["planning"],
    is_favorite: true,
    color_label: "none",
  },
  count: 0,
  preview: [],
};

describe("WhiteboardAdminView", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: [whiteboard] }),
    } as Response);
  });

  it("exposes the pressed state of the favorites filter", async () => {
    render(<WhiteboardAdminView />);

    const favoritesFilter = await screen.findByRole("button", {
      name: /favorites/i,
    });

    expect(favoritesFilter).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(favoritesFilter);

    await waitFor(() =>
      expect(favoritesFilter).toHaveAttribute("aria-pressed", "true"),
    );
  });

  it("retries failed reads and only patches metadata when favoriting", async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new Error("offline"));
    render(<WhiteboardAdminView />);
    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Unfavorite board" }),
    );
    expect(
      await screen.findByRole("button", { name: "Favorite board" }),
    ).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(fetch).toHaveBeenLastCalledWith(
      "/api/content/board-1",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ payload: { is_favorite: false } }),
      }),
    );
  });

  it("keeps a new board private and uses its creation response to open it", async () => {
    render(<WhiteboardAdminView />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Blank canvas" }),
    );
    fireEvent.change(screen.getByLabelText("Board name"), {
      target: { value: "My new board" },
    });
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        data: {
          ...whiteboard,
          _id: "created",
          payload: {
            ...whiteboard.payload,
            name: "My new board",
            elements: [],
            files: {},
            app_state: {},
          },
        },
      }),
    } as Response);
    fireEvent.click(screen.getByRole("button", { name: "Create board" }));
    expect(await screen.findByTestId("mock-excalidraw")).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenLastCalledWith(
      "/api/content",
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining('"is_public":false'),
      }),
    );
  });
});
