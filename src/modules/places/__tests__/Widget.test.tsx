import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import PlacesWidget from "../Widget";

describe("PlacesWidget", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    [
      "server error",
      () => Promise.resolve(new Response(null, { status: 500 })),
    ],
    ["network error", () => Promise.reject(new Error("Offline"))],
    ["empty payload", () => Promise.resolve(Response.json({ data: null }))],
  ])("shows an unavailable state on %s", async (_label, fetchResult) => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(fetchResult));
    render(<PlacesWidget />);

    expect(
      await screen.findByText("Unable to load places summary"),
    ).toBeInTheDocument();
    expect(screen.getByText("Open Places to retry")).toBeInTheDocument();
    expect(screen.queryByText("No places saved yet")).not.toBeInTheDocument();
  });

  it("shows a helpful empty state when no places are saved", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          data: { explore: 0, visited: 0, favourites: 0 },
        }),
      ),
    );
    render(<PlacesWidget />);

    expect(await screen.findByText("No places saved yet")).toBeInTheDocument();
    expect(
      screen.getByText("Add a spot to start your list."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Visited")).not.toBeInTheDocument();
  });

  it("renders singular copy and mini stats for saved places", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          data: { explore: 1, visited: 4, favourites: 2 },
        }),
      ),
    );
    render(<PlacesWidget />);

    expect(await screen.findByText("place to explore")).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
    expect(screen.getByText("Visited")).toBeInTheDocument();
    expect(screen.getByText("4")).toBeInTheDocument();
    expect(screen.getByText("Favourites")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
  });
});
