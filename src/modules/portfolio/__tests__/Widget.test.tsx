import { render, screen } from "@testing-library/react";
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PortfolioWidget from "../Widget";

describe("PortfolioWidget", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("shows the empty state when the summary endpoint has no profile payload", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: {},
        }),
    });

    render(React.createElement(PortfolioWidget));

    expect(await screen.findByText("No profile yet")).toBeInTheDocument();
    expect(
      await screen.findByText(
        "Set up a portfolio profile to unlock your dashboard summary.",
      ),
    ).toBeInTheDocument();
  });

  it("shows profile readiness from the portfolio summary", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: {
            full_name: "Avery Stone",
            hero_title: "Product Engineer",
            sub_headline: "Building thoughtful operating systems.",
            bio: "I design and build focused tools for work, writing, and personal systems.",
            skills: ["TypeScript", "React", "Next.js", "Product"],
            social_links: [
              { platform: "GitHub", url: "https://github.com/avery" },
              { platform: "Website", url: "https://avery.example" },
            ],
            available_for_hire: true,
          },
        }),
    });

    render(React.createElement(PortfolioWidget));

    expect(await screen.findByText("100%")).toBeInTheDocument();
    expect(screen.getByText("Product Engineer")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Building thoughtful operating systems. • open to opportunities",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("6/6 checks complete")).not.toBeInTheDocument();
  });

  it("shows a warning state when the summary response fails", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      json: () => Promise.resolve({ error: "Internal Server Error" }),
    });

    render(React.createElement(PortfolioWidget));

    expect(
      await screen.findByText("Unable to load portfolio summary"),
    ).toBeInTheDocument();
    expect(screen.getByText("Open Portfolio to retry")).toBeInTheDocument();
    expect(screen.queryByText("No profile yet")).not.toBeInTheDocument();
  });

  it("shows a warning state when the summary request rejects", async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error("Network error"));

    render(React.createElement(PortfolioWidget));

    expect(
      await screen.findByText("Unable to load portfolio summary"),
    ).toBeInTheDocument();
    expect(screen.getByText("Open Portfolio to retry")).toBeInTheDocument();
    expect(screen.queryByText("No profile yet")).not.toBeInTheDocument();
  });

  it("shows a warning state when the summary payload is missing", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({}),
    });

    render(React.createElement(PortfolioWidget));

    expect(
      await screen.findByText("Unable to load portfolio summary"),
    ).toBeInTheDocument();
    expect(screen.queryByText("No profile yet")).not.toBeInTheDocument();
  });
});
