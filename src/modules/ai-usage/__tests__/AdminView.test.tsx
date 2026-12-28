import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import AiUsageAdminView from "../AdminView";

describe("AiUsageAdminView", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    global.fetch = vi.fn().mockImplementation((url) => {
      if (url === "/api/ai-usage/providers") {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: [] }), // Crucial fix: return array, not object
        });
      }
      if (url === "/api/system" || url === "/api/ai-usage/limits") {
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

  it("renders the AI Usage view", async () => {
    render(<AiUsageAdminView />);
    await waitFor(
      () => {
        expect(screen.queryByText(/Loading/i)).toBeNull();
      },
      { timeout: 2000 },
    );

    expect(screen.getByText(/AI Usage Tracker/i)).toBeDefined();
    for (const name of [
      "Dashboard",
      "Providers",
      "Usage Log",
      "Setup Guides",
    ]) {
      fireEvent.click(screen.getByRole("button", { name }));
      expect(screen.getByRole("button", { name })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    }
  });

  it("keeps the provider form open and shows an inline error when save fails", async () => {
    const fetchMock = vi.mocked(global.fetch);
    fetchMock.mockImplementation((url, init) => {
      if (url === "/api/ai-usage/providers" && init?.method === "POST") {
        return Promise.resolve({
          ok: false,
          json: () =>
            Promise.resolve({ success: false, error: "Validation failed" }),
        } as Response);
      }
      if (url === "/api/ai-usage/providers") {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: [] }),
        } as Response);
      }
      if (url === "/api/ai-usage/limits") {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: {} }),
        } as Response);
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ data: [] }),
      } as Response);
    });

    render(<AiUsageAdminView />);
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());

    fireEvent.click(screen.getByRole("button", { name: "Providers" }));
    fireEvent.click(screen.getByRole("button", { name: "Add Provider" }));

    fireEvent.change(screen.getByPlaceholderText("e.g. Manthan's Personal"), {
      target: { value: "Work OpenAI" },
    });
    fireEvent.change(screen.getByPlaceholderText("sk-admin-..."), {
      target: { value: "sk-admin-invalid" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Add Provider" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Validation failed",
    );
    expect(screen.getByDisplayValue("Work OpenAI")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Dismiss provider error" }),
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows an inline error when toggling a provider fails", async () => {
    const provider = {
      _id: "prov-1",
      name: "Primary OpenAI",
      provider: "openai",
      admin_api_key: "sk-admi...1234",
      is_active: true,
      created_at: "2026-12-01T00:00:00.000Z",
    };

    vi.mocked(global.fetch).mockImplementation((url, init) => {
      if (url === "/api/ai-usage/providers/prov-1" && init?.method === "PUT") {
        return Promise.resolve({
          ok: false,
          json: () =>
            Promise.resolve({
              success: false,
              error: "Failed to pause provider",
            }),
        } as Response);
      }
      if (url === "/api/ai-usage/providers") {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: [provider] }),
        } as Response);
      }
      if (url === "/api/ai-usage/limits") {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: {} }),
        } as Response);
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ data: [] }),
      } as Response);
    });

    render(<AiUsageAdminView />);
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());

    fireEvent.click(screen.getByRole("button", { name: "Providers" }));
    fireEvent.click(screen.getByTitle("Pause"));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Failed to pause provider",
    );
  });
});
