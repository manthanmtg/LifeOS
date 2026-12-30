import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LendingWidget from "../Widget";

describe("LendingWidget", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows empty guidance when there are no open loans", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: {
            totalOutstanding: 0,
            openCount: 0,
          },
        }),
    });

    render(<LendingWidget />);

    expect(await screen.findByText("No open loans")).toBeInTheDocument();
    expect(
      screen.getByText("Open Lending to record or review loans"),
    ).toBeInTheDocument();
  });

  it("shows active loan count with accent highlight", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: {
            totalOutstanding: 150000,
            openCount: 1,
          },
        }),
    });

    render(<LendingWidget />);

    expect(await screen.findByText("1 open loan")).toBeInTheDocument();
    expect(
      screen.queryByText("Open Lending to record or review loans"),
    ).not.toBeInTheDocument();
  });

  it("shows fallback hero stat and retry hint on non-ok response", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      json: () => Promise.resolve({ error: "Forbidden" }),
    });

    render(<LendingWidget />);

    expect(
      await screen.findByText("Unable to load lending summary"),
    ).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.getByText("summary unavailable")).toBeInTheDocument();
    expect(screen.getByText("Open Lending to retry")).toBeInTheDocument();
    expect(screen.queryByText("No open loans")).not.toBeInTheDocument();
  });

  it("shows fallback hero stat and retry hint when fetch rejects", async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error("Network error"));

    render(<LendingWidget />);

    expect(
      await screen.findByText("Unable to load lending summary"),
    ).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.getByText("summary unavailable")).toBeInTheDocument();
    expect(screen.getByText("Open Lending to retry")).toBeInTheDocument();
    expect(screen.queryByText("No open loans")).not.toBeInTheDocument();
  });
});
