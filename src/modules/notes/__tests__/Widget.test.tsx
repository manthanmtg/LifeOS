import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import NotesWidget from "../Widget";

describe("NotesWidget", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("shows active count and dashboard-selected note titles", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: { total: 4, selected: ["Weekly review", "Launch"] },
        }),
    });

    render(<NotesWidget />);

    expect(await screen.findByText("4")).toBeInTheDocument();
    expect(screen.getByText("active notes")).toBeInTheDocument();
    expect(screen.getByText("Weekly review")).toBeInTheDocument();
    expect(screen.getByText("Launch")).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      "/admin/notes?dashboard=1",
    );
  });

  it("shows a warning highlight when the summary response is not ok", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      json: () => Promise.resolve({ error: "Internal Server Error" }),
    });

    render(<NotesWidget />);

    expect(await screen.findByText("Notes unavailable")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.getByText("notes summary unavailable")).toBeInTheDocument();
    expect(screen.getByText("Open Notes to retry")).toBeInTheDocument();
    expect(screen.queryByText("active notes")).not.toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute("href", "/admin/notes");
  });

  it("shows a warning highlight when the summary request rejects", async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error("Network error"));

    render(<NotesWidget />);

    expect(await screen.findByText("Notes unavailable")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.getByText("notes summary unavailable")).toBeInTheDocument();
    expect(screen.getByText("Open Notes to retry")).toBeInTheDocument();
    expect(screen.queryByText("active notes")).not.toBeInTheDocument();
  });

  it("uses singular label when there is one active note", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: { total: 1, selected: ["Quick thought"] },
        }),
    });

    render(<NotesWidget />);

    expect(await screen.findByText("1")).toBeInTheDocument();
    expect(screen.getByText("active note")).toBeInTheDocument();
    expect(screen.queryByText("active notes")).not.toBeInTheDocument();
  });

  it("shows the empty state prompt when there are no notes yet", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: { total: 0, selected: [] } }),
    });

    render(<NotesWidget />);

    expect(
      await screen.findByText("Create your first note"),
    ).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute("href", "/admin/notes");
  });
});
