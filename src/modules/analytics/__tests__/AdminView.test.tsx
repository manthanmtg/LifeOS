import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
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
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ data: [] }),
      });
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
    const timestamp = new Date().toISOString();
    const pending: Record<string, (value: unknown) => void> = {};
    global.fetch = vi.fn().mockImplementation((url: string) => {
      const q = new URL(url, "http://localhost").searchParams;
      const end = new Date(q.get("until")!);
      end.setHours(0, 0, 0, 0);
      const days =
        (Math.round((end.getTime() - Date.parse(q.get("from")!)) / 86400000) +
          1) /
        2;
      if (days === 30) {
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
                timestamp,
              },
            ],
          }),
        });
      }
      return new Promise((resolve) => {
        pending[days] = resolve;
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
            timestamp,
          },
        ],
      }),
    });
    await act(async () => pending[90](response("blog")));
    await act(async () => pending[7](response("expenses")));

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

  it("inspects one day without losing the period totals or module selection", async () => {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [today, yesterday].map((time, i) => ({
          _id: String(i),
          path: "/blog",
          module: "blog",
          action: "page_view",
          timestamp: time.toISOString(),
          device_type: "desktop",
        })),
      }),
    });
    render(<AnalyticsAdminView />);
    const picker = await screen.findByLabelText("Inspect a day");
    yesterday.setHours(0, 0, 0, 0);
    fireEvent.change(picker, {
      target: { value: String(yesterday.getTime()) },
    });
    expect(
      screen.getByRole("slider", { name: "Hour of day" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Total events 2/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Filter by Blog, 1,/ }),
    ).toBeInTheDocument();
    expect(
      within(
        screen.getByRole("region", { name: "Activity overview" }),
      ).getByText(/· 1 event$/),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear day" }));
    expect(
      screen.getByRole("button", { name: /Filter by Blog, 2,/ }),
    ).toBeInTheDocument();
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
      screen.getByRole("button", { name: /Page visits 1/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Total actions 0/ }),
    ).toBeInTheDocument();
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

  it("handles missing CLI metadata and singular event counts cleanly", async () => {
    const now = new Date().toISOString();
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: [
            {
              _id: "cli-1",
              source: "cli",
              path: "/api/cli/v1/expenses",
              module: "expenses",
              action: "list",
              device_type: "unknown",
              timestamp: now,
              metadata: { resource: "expenses", action: "list" },
            },
          ],
        }),
    });

    render(<AnalyticsAdminView />);

    const recentHeading = await screen.findByRole("heading", {
      name: "Recent events",
    });
    const recentSection = recentHeading.closest("section")!;
    const peakReadout = screen.getByText(/Peak · .* · 1 event$/);
    expect(peakReadout).toHaveAttribute("aria-live", "polite");
    expect(
      screen.getByRole("button", { name: /1 CLI call · 0 failed/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("group", { name: "Breakdown ranking view" }),
    ).toBeInTheDocument();
    expect(within(recentSection).getByText("CLI")).toBeInTheDocument();
    expect(within(recentSection).getByText("—")).toBeInTheDocument();
    expect(within(recentSection).queryByText(/undefined/i)).toBeNull();
  });

  it("exposes named regions, accessible heatmap grid roles, Home/End keys, and live pagination", async () => {
    const base = Date.now();
    const data = Array.from({ length: 12 }, (_, i) => ({
      _id: `ev-${i}`,
      path: `/mod-${i}`,
      module: `mod_${i}`,
      action: "page_view",
      device_type: "desktop",
      session_id: `s-${i}`,
      is_admin: false,
      timestamp: new Date(base - i * 60_000).toISOString(),
    }));
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data }),
    });

    render(<AnalyticsAdminView />);

    expect(
      await screen.findByRole("region", { name: "Modules" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Activity by hour" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Browser devices" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Top pages" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Traffic sources" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Recent events" }),
    ).toBeInTheDocument();

    const grid = screen.getByRole("grid", {
      name: "Events by weekday and hour",
    });
    expect(
      within(grid).getByRole("columnheader", { name: "Day" }),
    ).toBeTruthy();
    expect(
      within(grid).getByRole("columnheader", { name: "00:00" }),
    ).toHaveAttribute("aria-colspan", "4");
    expect(within(grid).getAllByRole("rowheader")).toHaveLength(7);

    fireEvent.focus(grid);
    const initialId = grid.getAttribute("aria-activedescendant")!;
    const rowStart =
      Math.floor(Number(initialId.replace("hour-", "")) / 24) * 24;
    fireEvent.keyDown(grid, { key: "Home" });
    expect(grid).toHaveAttribute("aria-activedescendant", `hour-${rowStart}`);
    fireEvent.keyDown(grid, { key: "End" });
    expect(grid).toHaveAttribute(
      "aria-activedescendant",
      `hour-${rowStart + 23}`,
    );

    const modulesRegion = screen.getByRole("region", { name: "Modules" });
    expect(within(modulesRegion).getByText("1–7 of 12")).toHaveAttribute(
      "aria-live",
      "polite",
    );
    const recentRegion = screen.getByRole("region", { name: "Recent events" });
    expect(within(recentRegion).getByText("1–10 of 12")).toHaveAttribute(
      "aria-live",
      "polite",
    );
  });
});
