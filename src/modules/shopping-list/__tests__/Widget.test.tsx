import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ShoppingListWidget from "../Widget";

function mockSummary(data: Record<string, unknown>) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data }),
    }),
  );
}

describe("ShoppingListWidget", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows empty state when no lists exist", async () => {
    mockSummary({ total: 0, openCount: 0, remaining: 0 });
    render(<ShoppingListWidget />);
    expect(await screen.findByText("No lists yet")).toBeInTheDocument();
    expect(
      screen.getByText("Create one before your next shop"),
    ).toBeInTheDocument();
  });

  it("shows active list count alongside remaining items", async () => {
    mockSummary({ total: 3, openCount: 2, remaining: 5 });
    render(<ShoppingListWidget />);
    expect(await screen.findByText("5 items left to buy")).toBeInTheDocument();
    expect(screen.getByText("Across 2 active lists")).toBeInTheDocument();
  });

  it("uses singular phrasing for one item on one active list", async () => {
    mockSummary({ total: 1, openCount: 1, remaining: 1 });
    render(<ShoppingListWidget />);
    expect(await screen.findByText("1 item left to buy")).toBeInTheDocument();
    expect(screen.getByText("Across 1 active list")).toBeInTheDocument();
  });

  it("shows success state when all tracked lists are completed", async () => {
    mockSummary({ total: 2, openCount: 0, remaining: 0 });
    render(<ShoppingListWidget />);
    expect(await screen.findByText("All lists completed")).toBeInTheDocument();
    expect(
      screen.getByText("Open to start or review lists"),
    ).toBeInTheDocument();
  });

  it("shows nothing left to buy with active list count", async () => {
    mockSummary({ total: 2, openCount: 1, remaining: 0 });
    render(<ShoppingListWidget />);
    expect(await screen.findByText("Nothing left to buy")).toBeInTheDocument();
    expect(screen.getByText("1 active list")).toBeInTheDocument();
  });

  it("shows unavailable state when summary fetch fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, json: () => Promise.resolve({}) }),
    );
    render(<ShoppingListWidget />);
    expect(
      await screen.findByText("Unable to load shopping lists"),
    ).toBeInTheDocument();
    expect(screen.getByText("Open Shopping List to retry")).toBeInTheDocument();
  });
});
