import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import AnalyticsAdminView, {
  getAverageSessionFormatted,
  getDeviceData,
} from "../AdminView";

vi.mock("next/dynamic", () => ({
  default: () => {
    const MockDynamic = () => null;
    return MockDynamic;
  },
}));

describe("AnalyticsAdminView", () => {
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

  it("renders the Analytics view", async () => {
    render(<AnalyticsAdminView />);
    await waitFor(
      () => {
        expect(screen.queryByText(/Loading/i)).toBeNull();
      },
      { timeout: 2000 },
    );

    expect(screen.getByText(/OS Analytics/i)).toBeDefined();
    const filters = screen.getByRole("button", { name: /filters/i });
    expect(filters).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(filters);
    expect(filters).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(screen.getByRole("button", { name: "Public Only" }));
    fireEvent.click(filters);
    expect(filters).toHaveTextContent("public");
  });

  it("shows an admin skeleton while metrics are loading", () => {
    global.fetch = vi.fn().mockImplementation(
      () =>
        new Promise(() => {
          // Keep the initial metrics request pending so the loading state is observable.
        }),
    );

    render(<AnalyticsAdminView />);

    expect(
      screen.getByRole("status", { name: /loading analytics/i }),
    ).toBeDefined();
    expect(screen.queryByText(/OS Analytics/i)).toBeNull();
  });

  it("keeps the latest date range when earlier requests finish later", async () => {
    const pending: Record<string, (value: unknown) => void> = {};
    global.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.endsWith("30")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            data: [
              {
                _id: "initial",
                module: "core",
                action: "page_view",
                path: "/",
                device_type: "desktop",
                session_id: "initial",
                timestamp: new Date().toISOString(),
              },
            ],
          }),
        });
      }
      return new Promise((resolve) => {
        pending[url] = resolve;
      });
    });

    render(<AnalyticsAdminView />);
    fireEvent.click(
      await screen.findByRole("button", { name: /Unique sessions/ }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Split by traffic" }));
    fireEvent.click(screen.getByRole("button", { name: "7 days" }));
    fireEvent.click(screen.getByRole("button", { name: "90 days" }));

    const response = (module: string) => ({
      ok: true,
      json: async () => ({
        data: [
          {
            _id: module,
            module,
            action: "page_view",
            path: "/",
            device_type: "desktop",
            session_id: module,
            timestamp: new Date().toISOString(),
          },
        ],
      }),
    });
    await act(async () => pending["/api/metrics?days=90"](response("blog")));
    await act(async () => pending["/api/metrics?days=7"](response("expenses")));

    expect(
      screen.getByRole("button", { name: /Unique sessions/ }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("button", { name: "Split by traffic" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "90 days" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("option", { name: "Blog" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Expenses" })).toBeNull();
  });

  it("aggregates device data in display order", () => {
    const deviceData = getDeviceData([
      { device_type: "mobile" },
      { device_type: "desktop" },
      { device_type: "tablet" },
      { device_type: "mobile" },
      { device_type: "unknown" },
    ]);

    expect(deviceData).toEqual([
      { name: "Desktop", value: 1 },
      { name: "Mobile", value: 2 },
      { name: "Tablet", value: 1 },
    ]);
  });

  it("formats average session duration from the provided metric subset", () => {
    const avgSession = getAverageSessionFormatted([
      { action: "session_end", value: 30_000 },
      { action: "page_view", value: 10_000 },
      { action: "session_end", value: 90_000 },
    ]);

    expect(avgSession).toBe("1m 0s");
  });

  it("keeps all modules selectable in the module filter after selecting one", async () => {
    const now = new Date().toISOString();
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: [
            {
              _id: "1",
              path: "/blog",
              module: "blog",
              action: "page_view",
              device_type: "desktop",
              session_id: "sess-1",
              is_admin: false,
              timestamp: now,
            },
            {
              _id: "2",
              path: "/admin/expenses",
              module: "expenses",
              action: "create_expense",
              device_type: "mobile",
              session_id: "sess-2",
              is_admin: true,
              timestamp: now,
            },
          ],
        }),
    });

    render(<AnalyticsAdminView />);

    const moduleSelect = await screen.findByLabelText("Filter by module");
    expect(screen.getByRole("option", { name: "Blog" })).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Expenses" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Filter by Blog,/ }));
    expect(
      screen.getByRole("button", { name: /Total events 1/ }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Clear filters/ }));
    expect(moduleSelect).toHaveValue("all");
    fireEvent.change(moduleSelect, { target: { value: "blog" } });
    expect(moduleSelect).toHaveValue("blog");
    expect(
      screen.getByRole("option", { name: "Expenses" }),
    ).toBeInTheDocument();

    const actionsBtn = screen.getByRole("button", { name: "Actions" });
    fireEvent.click(actionsBtn);
    expect(actionsBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("option", { name: "Blog" })).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Expenses" }),
    ).toBeInTheDocument();
  });
});
