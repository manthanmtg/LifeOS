import {
  render,
  screen,
  waitFor,
  fireEvent,
  within,
} from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import PeopleAdminView from "../AdminView";

describe("PeopleAdminView", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("logs only after choosing a type and keeps the directory open", async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => ({
      ok: true,
      json: async () => ({
        data:
          url === "/api/system"
            ? {}
            : [
                {
                  _id: "p1",
                  payload: {
                    name: "Jane",
                    relationship: "friend",
                    interactions: [],
                    is_favorite: true,
                  },
                },
              ],
      }),
    }));
    global.fetch = fetchMock;
    render(<PeopleAdminView />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Log interaction with Jane" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Log interaction",
    });
    expect(
      fetchMock.mock.calls.some(([, opts]) => opts?.method === "PUT"),
    ).toBe(false);
    fireEvent.click(within(dialog).getByRole("button", { name: "Call" }));
    expect(await screen.findByText("Call · today")).toBeTruthy();
    const writes = fetchMock.mock.calls.filter(
      ([, opts]) => opts?.method === "PUT",
    );
    expect(writes).toHaveLength(1);
    expect(writes[0][0]).toBe("/api/content/p1");
    const { payload } = JSON.parse(writes[0][1].body);
    expect(payload.interactions).toEqual([
      { type: "call", date: payload.last_contacted },
    ]);
  });

  it("renders and interacts with people tabs", async () => {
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
          json: () =>
            Promise.resolve({
              data: [
                {
                  _id: "p1",
                  _collection: "people",
                  payload: {
                    name: "John Doe",
                    relationship: "friend",
                    status: "active",
                    birthday: "1990-01-01",
                    last_contacted: "2024-01-01",
                    interests: [],
                    tags: [],
                    social_links: [],
                    interactions: [],
                    notes: "Test Note",
                  },
                },
              ],
            }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });

    render(<PeopleAdminView />);

    await waitFor(
      () => {
        expect(screen.queryByText(/Loading/i)).toBeNull();
      },
      { timeout: 2000 },
    );

    expect(screen.getByText("People")).toBeTruthy();

    // Find person card
    const card = await screen.findByRole("heading", { name: /John Doe/i });
    fireEvent.click(within(card).getByRole("button"));

    // Verify detail view content
    await waitFor(() => {
      expect(screen.getByText(/Test Note/i)).toBeTruthy();
    });
    expect(screen.getByText(/friend/i)).toBeTruthy();
  });

  it("opens people reminder settings and persists relationship overrides", async () => {
    global.fetch = vi.fn().mockImplementation((url, init) => {
      if (url === "/api/system" && init?.method === "PUT") {
        return Promise.resolve({ ok: true });
      }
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

    render(<PeopleAdminView />);

    fireEvent.click(
      await screen.findByRole("button", { name: /People reminders/i }),
    );
    const friendRow = await screen.findByRole("group", {
      name: /Birthday Friend/i,
    });
    fireEvent.click(
      within(friendRow).getByRole("radio", { name: /Override/i }),
    );
    fireEvent.click(screen.getByRole("button", { name: /^Save$/i }));

    await waitFor(() =>
      expect(global.fetch).toHaveBeenCalledWith(
        "/api/system",
        expect.objectContaining({
          method: "PUT",
          body: expect.stringContaining('"peopleSettings"'),
        }),
      ),
    );
  });
});
