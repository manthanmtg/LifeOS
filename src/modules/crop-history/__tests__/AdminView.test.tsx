import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import CropHistoryAdminView from "../AdminView";
import { navigationState } from "@/test/mocks/navigation";
import { _resetSystemCache } from "@/hooks/useModuleSettings";

vi.mock("../SpreadsheetTab", () => ({
  SpreadsheetTab: ({
    crops,
    activeCrop,
    setActiveCropId,
  }: {
    crops: { id: string; name: string }[];
    activeCrop?: { name: string };
    setActiveCropId: (id: string) => void;
  }) => (
    <div>
      {crops.map((c) => (
        <button key={c.id} onClick={() => setActiveCropId(c.id)}>
          {c.name}
        </button>
      ))}
      <p>{activeCrop?.name} Records</p>
    </div>
  ),
}));
vi.mock("recharts", () => {
  const Component = ({ children }: { children?: React.ReactNode }) => (
    <div>{children}</div>
  );
  return {
    Area: Component,
    CartesianGrid: Component,
    ComposedChart: ({ children }: { children?: React.ReactNode }) => (
      <svg>{children}</svg>
    ),
    Line: Component,
    LineChart: Component,
    ReferenceLine: Component,
    ResponsiveContainer: Component,
    Tooltip: Component,
    XAxis: Component,
    YAxis: Component,
  };
});

describe("CropHistoryAdminView", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    _resetSystemCache();
    window.history.replaceState(null, "", "/admin/crop-history?source=preview");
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

  it("renders the Crop History view", async () => {
    render(<CropHistoryAdminView />);
    await waitFor(
      () => {
        expect(screen.queryByText(/Loading/i)).toBeNull();
      },
      { timeout: 2000 },
    );

    expect(
      screen.getByRole("heading", { name: /Crop History/i }),
    ).toBeDefined();
  });
  it("shares crop selection between Spreadsheet and Analytics", async () => {
    const crop = (id: string, name: string) => ({
      id,
      name,
      scheduleType: "yearly",
      sourceFields: [{ id: "weight", name: "Weight", type: "number" }],
      summaryFields: [],
      calculatedFields: [],
    });
    vi.mocked(global.fetch).mockImplementation(async (url) => {
      if (url === "/api/system")
        return {
          ok: true,
          json: async () => ({
            data: {
              cropHistorySettings: {
                crops: [crop("a", "Areca"), crop("b", "Coffee")],
                sources: [{ id: "north", name: "North" }],
              },
            },
          }),
        } as Response;
      if (String(url).includes("/api/content"))
        return {
          ok: true,
          json: async () => ({
            data: ["a", "b"].map((id) => ({
              _id: id,
              created_at: "",
              payload: {
                crop_id: id,
                schedule_period: "2026",
                source_data: { north: { weight: id === "a" ? 10 : 20 } },
                summary_data: {},
              },
            })),
          }),
        } as Response;
      return { ok: true, json: async () => ({ data: [] }) } as Response;
    });
    const { rerender } = render(<CropHistoryAdminView />);
    const syncUrl = () => {
      navigationState.searchParams = new URLSearchParams(
        window.location.search,
      );
      rerender(<CropHistoryAdminView />);
    };
    fireEvent.click(await screen.findByRole("button", { name: "Coffee" }));
    syncUrl();
    fireEvent.click(screen.getByRole("tab", { name: "Analytics" }));
    syncUrl();
    expect(navigationState.searchParams.get("source")).toBe("preview");
    expect(navigationState.searchParams.get("tab")).toBe("analytics");
    expect(
      await screen.findByRole("button", { name: "Coffee", pressed: true }),
    ).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Areca" }));
    syncUrl();
    fireEvent.click(screen.getByRole("tab", { name: "Spreadsheet" }));
    syncUrl();
    expect(await screen.findByText(/Areca Records/)).toBeDefined();
  });

  it("wires accessible tab/tabpanel relationships and roving arrow-key focus", async () => {
    const { rerender } = render(<CropHistoryAdminView />);
    const syncUrl = () => {
      navigationState.searchParams = new URLSearchParams(
        window.location.search,
      );
      rerender(<CropHistoryAdminView />);
    };

    const spreadsheetTab = await screen.findByRole("tab", {
      name: "Spreadsheet",
    });
    const analyticsTab = screen.getByRole("tab", { name: "Analytics" });
    const docsTab = screen.getByRole("tab", { name: "Docs" });

    expect(spreadsheetTab).toHaveAttribute(
      "id",
      "crop-history-spreadsheet-tab",
    );
    expect(spreadsheetTab).toHaveAttribute("tabindex", "0");
    expect(analyticsTab).toHaveAttribute("tabindex", "-1");
    expect(
      screen.getByRole("tabpanel", { name: "Spreadsheet" }),
    ).toHaveAttribute("aria-labelledby", "crop-history-spreadsheet-tab");

    spreadsheetTab.focus();
    fireEvent.keyDown(spreadsheetTab, { key: "ArrowRight" });
    syncUrl();
    expect(analyticsTab).toHaveFocus();
    expect(analyticsTab).toHaveAttribute("aria-selected", "true");
    expect(analyticsTab).toHaveAttribute("tabindex", "0");
    expect(spreadsheetTab).toHaveAttribute("tabindex", "-1");
    expect(screen.getByRole("tabpanel", { name: "Analytics" })).toHaveAttribute(
      "aria-labelledby",
      "crop-history-analytics-tab",
    );

    fireEvent.keyDown(analyticsTab, { key: "End" });
    syncUrl();
    expect(docsTab).toHaveFocus();
    expect(screen.getByRole("tabpanel", { name: "Docs" })).toHaveAttribute(
      "aria-labelledby",
      "crop-history-docs-tab",
    );

    fireEvent.keyDown(docsTab, { key: "Home" });
    syncUrl();
    expect(spreadsheetTab).toHaveFocus();
  });
});
