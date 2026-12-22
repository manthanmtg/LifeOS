import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import IdeasWidget from "../Widget";

afterEach(() => vi.unstubAllGlobals());

describe("IdeasWidget", () => {
  it("shows a successful summary", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ data: { total: 3, reviewCount: 1 } }),
      }),
    );
    render(<IdeasWidget />);
    expect(await screen.findByText("3")).toBeInTheDocument();
    expect(screen.getByText("1 idea needs review")).toBeInTheDocument();
  });

  it("does not report zero ideas when the summary request fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
    render(<IdeasWidget />);
    expect(
      await screen.findByText("Idea metrics unavailable"),
    ).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
  });

  it("uses singular labels for one idea and uses accent styling for empty state", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            data: { total: 1, reviewCount: 0, exploring: 1 },
          }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            data: { total: 0, reviewCount: 0, exploring: 0 },
          }),
        }),
    );

    const { unmount } = render(<IdeasWidget />);
    expect(await screen.findByText("captured idea")).toBeInTheDocument();
    expect(screen.getByText("1 idea is exploring")).toBeInTheDocument();
    unmount();

    render(<IdeasWidget />);
    const emptyText = await screen.findByText("No ideas yet");
    expect(emptyText.closest("div.rounded-xl")).toHaveClass(
      "border-accent/20",
      "bg-accent/5",
    );
  });
});
