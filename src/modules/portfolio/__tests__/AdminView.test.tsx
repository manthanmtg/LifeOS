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
});
