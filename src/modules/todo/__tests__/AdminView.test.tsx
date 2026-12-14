import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import TodoAdminView from "../AdminView";

const mockTodo = {
  _id: "todo-1",
  module_type: "todo" as const,
  is_public: false,
  created_at: "2026-08-28T00:00:00.000Z",
  updated_at: "2026-08-28T00:00:00.000Z",
  payload: {
    title: "Review project plan",
    priority: "medium" as const,
    completed: false,
  },
};

describe("TodoAdminView", () => {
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

  it("leads with Quick Add and groups controls while moving metrics into Insights", async () => {
    render(<TodoAdminView />);
    await waitFor(
      () => {
        expect(screen.queryByText(/Loading/i)).toBeNull();
      },
      { timeout: 2000 },
    );

    // Quick Add and empty/active task region render immediately without metrics stacked above
    expect(
      screen.getByPlaceholderText(/What objective will you conquer/i),
    ).toBeDefined();
    expect(screen.queryByText(/Focus Score/i)).toBeNull();
    expect(
      screen.getByRole("region", { name: /search, sort, and filter tasks/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Clean Slate/i)).toBeDefined();

    // Performance metrics are accessible on demand via Insights
    fireEvent.click(screen.getByRole("button", { name: /insights/i }));
    const insightsDialog = await screen.findByRole("dialog", {
      name: /insights/i,
    });
    expect(insightsDialog).toBeInTheDocument();
    expect(
      within(insightsDialog).getByText(/Focus Score/i),
    ).toBeInTheDocument();
    expect(within(insightsDialog).getByText(/Velocity/i)).toBeInTheDocument();
    expect(within(insightsDialog).getByText(/Pressure/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /close insights/i }));
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: /insights/i }),
      ).not.toBeInTheDocument();
    });
  });

  it("keeps a failed load distinct from an empty task list and retries it", async () => {
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        json: async () => ({ error: "Service unavailable" }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [mockTodo] }),
      });

    render(<TodoAdminView />);

    expect(
      await screen.findByRole("alert", {
        name: /couldn't load your objectives/i,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Clean Slate/i)).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /retry loading objectives/i }),
    );

    expect(await screen.findByText(mockTodo.payload.title)).toBeInTheDocument();
  });

  it("shows a locally created task after the initial load fails", async () => {
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        json: async () => ({ error: "Service unavailable" }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: mockTodo }),
      });

    render(<TodoAdminView />);

    await screen.findByRole("alert", {
      name: /couldn't load your objectives/i,
    });

    fireEvent.change(screen.getByRole("textbox", { name: "Task title" }), {
      target: { value: mockTodo.payload.title },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add task" }));

    expect(await screen.findByText(mockTodo.payload.title)).toBeInTheDocument();
  });

  it("keeps loaded objectives available when a recovery refresh fails", async () => {
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [mockTodo] }),
      })
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValueOnce({
        ok: false,
        json: async () => ({ error: "Service unavailable" }),
      });

    render(<TodoAdminView />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Mark as complete" }),
    );

    expect(
      await screen.findByRole("alert", {
        name: /couldn't load your objectives/i,
      }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /done filter/i }));

    expect(await screen.findByText(mockTodo.payload.title)).toBeInTheDocument();
  });
});
