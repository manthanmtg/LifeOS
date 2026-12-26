import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ReadingWidget from "../Widget";

describe("ReadingWidget", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    { ok: false, json: () => Promise.resolve({}) },
    { ok: true, json: () => Promise.resolve({}) },
  ])(
    "shows an unavailable summary instead of an empty queue",
    async (response) => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
      render(<ReadingWidget />);
      expect(
        await screen.findByText("Unable to load reading summary"),
      ).toBeInTheDocument();
      expect(screen.queryByText("Queue empty")).not.toBeInTheDocument();
      expect(screen.queryByText("0 absorbed")).not.toBeInTheDocument();
    },
  );

  it("shows an empty queue when the summary is available", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            data: {
              unreadCount: 0,
              readCount: 0,
              highPriorityCount: 0,
              typeCount: 0,
              topPriority: null,
            },
          }),
      }),
    );
    render(<ReadingWidget />);
    expect(await screen.findByText("Queue empty")).toBeInTheDocument();
    expect(screen.getByText("Save a link to read later")).toBeInTheDocument();
  });

  it("shows a helpful subtext when queued items have no high priority", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            data: {
              unreadCount: 3,
              readCount: 1,
              highPriorityCount: 0,
              typeCount: 1,
              topPriority: null,
            },
          }),
      }),
    );
    render(<ReadingWidget />);
    expect(await screen.findByText("No high priority")).toBeInTheDocument();
    expect(
      screen.getByText("Open Reading to pick your next read"),
    ).toBeInTheDocument();
  });

  it("omits the extra summary footer to stay within the widget contract", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            data: {
              unreadCount: 4,
              readCount: 12,
              highPriorityCount: 2,
              typeCount: 3,
              topPriority: { title: "Designing Data-Intensive Applications" },
            },
          }),
      }),
    );
    render(<ReadingWidget />);
    expect(
      await screen.findByText("Designing Data-Intensive Applications"),
    ).toBeInTheDocument();
    expect(screen.getByText("4")).toBeInTheDocument();
    expect(screen.getByText("2 high priority items")).toBeInTheDocument();
    expect(screen.queryByText("12 absorbed")).not.toBeInTheDocument();
    expect(screen.queryByText("3 types")).not.toBeInTheDocument();
  });
});
