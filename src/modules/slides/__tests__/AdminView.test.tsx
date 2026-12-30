import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import React from "react";
import SlidesAdminView from "../AdminView";

vi.unmock("framer-motion");

vi.mock("../DeckPreview", () => ({
  DeckPreview: () =>
    React.createElement("div", { "data-testid": "deck-preview" }),
}));

vi.mock("../Viewer", () => ({
  SlideViewer: () =>
    React.createElement("div", { "data-testid": "slide-viewer" }),
}));

describe("SlidesAdminView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows a skeleton instead of loading text during the initial fetch", () => {
    global.fetch = vi.fn(
      () => new Promise<Response>(() => undefined),
    ) as unknown as typeof fetch;

    render(React.createElement(SlidesAdminView));

    expect(screen.queryByText(/Loading your decks/i)).toBeNull();
  });

  it("validates tag limits before submitting a deck", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] }),
    });

    render(React.createElement(SlidesAdminView));

    fireEvent.click(screen.getByRole("button", { name: /new deck/i }));
    const titleInput = await screen.findByLabelText(/title/i);
    fireEvent.change(titleInput, {
      target: { value: "Quarterly planning" },
    });
    fireEvent.change(screen.getByLabelText(/deck url/i), {
      target: { value: "https://example.com/deck" },
    });
    fireEvent.change(screen.getByLabelText(/tags/i), {
      target: {
        value: Array.from({ length: 21 }, (_, index) => `tag-${index}`).join(
          ", ",
        ),
      },
    });

    fireEvent.click(screen.getByRole("button", { name: /create/i }));

    expect(
      await screen.findByText("Use 20 tags or fewer."),
    ).toBeInTheDocument();
    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));
  });

  it("loads only metadata until editing and keeps the original upload on rename", async () => {
    const metadata = {
      _id: "sample",
      module_type: "deck",
      created_at: "2026-01-01",
      is_public: false,
      payload: {
        title: "Notes",
        format: "html",
        visibility: "private",
        tags: ["weekly"],
        file_name: "notes.html",
        file_size: 2,
        embed_enabled: false,
      },
    };
    const payload = {
      ...metadata.payload,
      deck_url: "data:text/html;base64,SGk=",
    };
    const request = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [metadata] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: { ...metadata, payload } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: { success: true } }),
      });
    global.fetch = request;
    render(<SlidesAdminView />);
    const edit = await screen.findByRole("button", { name: "Edit Notes" });
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][0]).toBe(
      "/api/content?module_type=deck&view=library",
    );
    expect(document.querySelector("iframe")).toBeNull();
    fireEvent.click(edit);
    fireEvent.change(await screen.findByLabelText("Title"), {
      target: { value: "New notes" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(
      await screen.findByRole("button", { name: "Edit New notes" }),
    ).toBeInTheDocument();
    expect(request).toHaveBeenCalledTimes(3);
    expect(request.mock.calls[1][0]).toBe("/api/content/sample");
    expect(request.mock.calls[2][1].method).toBe("PUT");
    expect(JSON.parse(request.mock.calls[2][1].body)).toEqual({
      is_public: false,
      payload: { ...payload, title: "New notes" },
    });
  });

  it("exposes accessible filter controls, view mode group, and empty search status", async () => {
    const metadata = {
      _id: "sample",
      module_type: "deck",
      created_at: "2026-01-01",
      is_public: false,
      payload: {
        title: "Notes",
        format: "html",
        visibility: "private",
        tags: ["weekly"],
        file_name: "notes.html",
        file_size: 2,
        embed_enabled: false,
      },
    };
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: [metadata] }),
    }) as unknown as typeof fetch;

    render(<SlidesAdminView />);

    const filtersButton = await screen.findByRole("button", {
      name: "Deck filters",
    });
    expect(filtersButton).toHaveAttribute(
      "aria-controls",
      "deck-filters-panel",
    );
    expect(document.getElementById("deck-filters-panel")).not.toBeNull();
    expect(
      screen.getByRole("group", { name: "View mode" }),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByRole("searchbox", { name: "Search decks" }), {
      target: { value: "does-not-exist" },
    });

    expect(await screen.findByRole("status")).toHaveTextContent(
      "No matching decks",
    );
  });
});
