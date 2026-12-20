import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import IdeasAdminView from "../AdminView";

const adminIdeas = [
  {
    _id: "idea-admin-1",
    created_at: "2026-03-01T09:00:00.000Z",
    updated_at: "2026-03-02T10:15:00.000Z",
    payload: {
      title: "Portfolio teaser video",
      description: "Short concept for a motion-heavy portfolio teaser.",
      notes: "Start with 9:16 framing and crop variants later.",
      category: "Creative",
      status: "raw",
      tags: ["video", "portfolio"],
      priority: "medium",
      promoted_to_portfolio: false,
      order: 0,
    },
  },
];

describe("IdeasAdminView", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    global.fetch = vi.fn().mockImplementation((url) => {
      if (url === "/api/system") {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: {} }),
        });
      }
      if (typeof url === "string" && url.includes("/api/content")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: adminIdeas }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });
  });

  it("renders the Ideas view", async () => {
    render(<IdeasAdminView />);
    await waitFor(
      () => {
        expect(screen.queryByText(/loading/i)).toBeNull();
      },
      { timeout: 2000 },
    );

    expect(
      await screen.findByRole("heading", { name: "Ideas" }),
    ).toBeInTheDocument();
  });

  it("retries a failed board request and adds a private quick capture without refetching", async () => {
    const api = vi.fn().mockImplementation(async (url, options) => {
      if (url === "/api/system")
        return { ok: true, json: async () => ({ data: {} }) };
      if (options?.method === "POST")
        return {
          ok: true,
          json: async () => ({
            data: {
              ...adminIdeas[0],
              payload: JSON.parse(options.body).payload,
            },
          }),
        };
      return { ok: true, json: async () => ({ data: [] }) };
    });
    let first = true;
    global.fetch = async (url, options) => {
      if (first && url === "/api/content?module_type=idea") {
        first = false;
        return new Response(null, { status: 503 });
      }
      return api(url, options);
    };
    render(<IdeasAdminView />);
    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
    const input = await screen.findByLabelText("Quick capture");
    fireEvent.change(input, { target: { value: "Seed library" } });
    fireEvent.submit(input.closest("form")!);
    expect(await screen.findByText("Seed library")).toBeInTheDocument();
    expect(
      api.mock.calls.filter(([url]) => url === "/api/content?module_type=idea"),
    ).toHaveLength(1);
    expect(api).toHaveBeenCalledWith(
      "/api/content",
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining('"is_public":false'),
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Edit Seed library" }));
    expect(screen.getByRole("button", { name: "Save changes" })).toBeVisible();
    expect(screen.queryByText("Idea added")).not.toBeVisible();
  });

  it("opens modal details from an admin idea card and closes on backdrop click", async () => {
    render(<IdeasAdminView />);

    await screen.findByRole("button", {
      name: /open details for portfolio teaser video/i,
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: /open details for portfolio teaser video/i,
      }),
    );

    expect(
      screen.getByRole("dialog", { name: /portfolio teaser video/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/start with 9:16 framing/i)).toBeInTheDocument();
    expect(screen.getByText(/created/i)).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /close idea details/i }),
    );

    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: /portfolio teaser video/i }),
      ).not.toBeInTheDocument();
    });
  });

  it("filters ideas by category and clears filters", async () => {
    render(<IdeasAdminView />);

    await screen.findByRole("button", {
      name: /open details for portfolio teaser video/i,
    });

    fireEvent.change(screen.getByLabelText(/filter by category/i), {
      target: { value: "Creative" },
    });

    expect(
      screen.getByRole("button", {
        name: /open details for portfolio teaser video/i,
      }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /clear filters/i }));

    expect(screen.getByLabelText(/filter by category/i)).toHaveValue("all");
  });

  it("shows a capture-focused empty state when there are no ideas", async () => {
    global.fetch = vi.fn().mockImplementation((url) => {
      if (url === "/api/system") {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: {} }),
        });
      }
      if (typeof url === "string" && url.includes("/api/content")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: [] }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });

    render(<IdeasAdminView />);

    expect(
      await screen.findByText(/no ideas captured yet/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/no ideas match/i)).not.toBeInTheDocument();
  });
});
