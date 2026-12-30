import { render, screen, waitFor } from "@testing-library/react";
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PeopleWidget from "../Widget";

describe("PeopleWidget", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("keeps the dashboard tile to one hero metric and one detail", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: {
            total: 12,
            favorites: 3,
            staleCount: 2,
            healthScore: 88,
          },
        }),
    });

    render(React.createElement(PeopleWidget));

    expect(await screen.findByText("12")).toBeInTheDocument();
    expect(screen.getByText("people you know")).toBeInTheDocument();
    expect(screen.getByText("2 to catch up with")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.queryByText(/favorites/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/health/i)).not.toBeInTheDocument();
    });
  });

  it("uses singular labels and tomorrow copy for single-unit counts", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: {
            total: 1,
            favorites: 0,
            staleCount: 1,
            recentlyContactedCount: 0,
            upcomingBirthdaysCount: 0,
            healthScore: 0,
            stalestPerson: { name: "Alex", daysSince: 1 },
          },
        }),
    });

    const { unmount } = render(React.createElement(PeopleWidget));

    expect(await screen.findByText("person you know")).toBeInTheDocument();
    expect(screen.getByText("Alex · 1 day since contact")).toBeInTheDocument();
    unmount();

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: {
            total: 1,
            favorites: 0,
            staleCount: 0,
            recentlyContactedCount: 1,
            upcomingBirthdaysCount: 1,
            healthScore: 100,
            nextBirthday: { name: "Sam", daysUntil: 1 },
          },
        }),
    });

    render(React.createElement(PeopleWidget));

    expect(await screen.findByText("Sam’s birthday")).toBeInTheDocument();
    expect(screen.getByText("Tomorrow")).toBeInTheDocument();
  });

  it("shows a birthday today even when contacts need a catch-up", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: {
            total: 2,
            staleCount: 1,
            nextBirthday: { name: "Sam", daysUntil: 0 },
          },
        }),
    });

    render(React.createElement(PeopleWidget));

    expect(await screen.findByText("Sam’s birthday")).toBeInTheDocument();
    expect(screen.getByText("Today")).toBeInTheDocument();
    expect(screen.queryByText("1 to catch up with")).not.toBeInTheDocument();
  });

  it("skips summary parsing when the tile unmounts before the fetch resolves", async () => {
    let resolveFetch: (response: { json: () => Promise<unknown> }) => void;
    const json = vi.fn().mockResolvedValue({
      data: {
        total: 12,
        staleCount: 2,
      },
    });
    global.fetch = vi.fn().mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        }),
    );

    const { unmount } = render(React.createElement(PeopleWidget));

    await waitFor(() => expect(global.fetch).toHaveBeenCalled());
    unmount();
    resolveFetch!({ json });

    await Promise.resolve();
    await Promise.resolve();

    expect(json).not.toHaveBeenCalled();
  });
});
