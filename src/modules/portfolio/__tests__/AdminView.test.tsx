import { render, screen, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import PortfolioAdminView from "../AdminView";

describe("PortfolioAdminView", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    global.fetch = vi.fn().mockImplementation((url) => {
      if (url === "/api/system") {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: {} }),
        });
      }
      if (url.includes("/api/content")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: [] }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });
  });

  it("opens a saved profile with no optional sub-headline", async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: [
            {
              _id: "1",
              payload: {
                full_name: "Riley",
                hero_title: "Writing software",
                bio: "An engineer",
                skills: [],
                social_links: [],
              },
            },
          ],
        }),
      ),
    );
    render(<PortfolioAdminView />);
    expect(
      await screen.findByDisplayValue("Writing software"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Themes" })).toBeInTheDocument();
  });
  it("renders the Portfolio view", async () => {
    render(<PortfolioAdminView />);
    await waitFor(
      () => {
        expect(screen.queryByText(/Loading/i)).toBeNull();
      },
      { timeout: 2000 },
    );

    expect(screen.getByText(/Portfolio Editor/i)).toBeDefined();
  });

  it("exposes accessible labels and invalid state for studio tabs, bio, and social links", async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: [
            {
              _id: "1",
              payload: {
                full_name: "Riley",
                hero_title: "Writing software",
                bio: "a".repeat(1001),
                skills: [],
                social_links: [
                  { platform: "GitHub", url: "not-a-url" },
                  { platform: "", url: "https://example.com" },
                ],
              },
            },
          ],
        }),
      ),
    );
    render(<PortfolioAdminView />);

    const group = await screen.findByRole("group", {
      name: "Portfolio Studio sections",
    });
    expect(group).toBeInTheDocument();

    const bio = screen.getByLabelText("Bio");
    expect(bio).toHaveAttribute("aria-describedby", "profile-bio-count");
    expect(bio).toHaveAttribute("aria-invalid", "true");

    expect(screen.getByLabelText("Social link 1 platform")).toBeInTheDocument();
    expect(screen.getByLabelText("Social link 1 URL")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(
      screen.getByRole("button", { name: "Remove GitHub" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Social link 2 URL")).not.toHaveAttribute(
      "aria-invalid",
    );
    expect(
      screen.getByRole("button", { name: "Remove social link 2" }),
    ).toBeInTheDocument();
  });
});
