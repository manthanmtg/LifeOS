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
  });
});
