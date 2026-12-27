import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import JournalWidget from "../Widget";

describe("JournalWidget", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("distinguishes an unavailable summary from an empty journal", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      json: () => Promise.resolve({ error: "Service unavailable" }),
    });

    render(<JournalWidget />);

    expect(
      await screen.findByText("Unable to load journal summary"),
    ).toBeInTheDocument();
    expect(screen.getByText("journal summary unavailable")).toBeInTheDocument();
    expect(screen.queryByText("No entries yet")).not.toBeInTheDocument();
  });

  it("shows empty-state guidance when there are no entries", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: { total: 0, today: 0 } }),
    });

    render(<JournalWidget />);

    expect(await screen.findByText("No entries yet")).toBeInTheDocument();
    expect(screen.getByText("0")).toBeInTheDocument();
    expect(screen.getByText("entries")).toBeInTheDocument();
  });

  it("prompts to write when entries exist but none today", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: { total: 5, today: 0 } }),
    });

    render(<JournalWidget />);

    expect(await screen.findByText("Write about today")).toBeInTheDocument();
    expect(screen.getByText("5")).toBeInTheDocument();
    expect(screen.getByText("entries")).toBeInTheDocument();
  });

  it("highlights entries logged today", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: { total: 1, today: 1 } }),
    });

    render(<JournalWidget />);

    expect(await screen.findByText("1 entry today")).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
    expect(screen.getByText("entry")).toBeInTheDocument();
  });
});
