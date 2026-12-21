import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { describe, expect, it, vi, afterEach } from "vitest";
import { _resetSystemCache } from "@/hooks/useModuleSettings";
import { cropArt } from "../components/CropArtwork";
import { HarvestRecords, SeasonSummary } from "../components/HarvestOverview";
import { buildCropAnalyticsModel } from "../lib/analytics-data";
import type { CropConfig } from "../AdminView";
const crop: CropConfig = {
  id: "test",
  name: "Coffee",
  scheduleType: "yearly",
  sourceFields: [{ id: "kg", name: "Weight", unit: "kg", type: "number" }],
  summaryFields: [{ id: "price", name: "Price", type: "number" }],
  calculatedFields: [
    {
      id: "amount",
      name: "Income",
      format: "currency",
      formula: "SUM(kg) * price",
    },
  ],
};
const areas = [
  { id: "a", name: "North" },
  { id: "b", name: "South" },
];
const records = [10, 20, undefined].map((kg, i) => ({
  payload: {
    crop_id: "test",
    schedule_period: "202" + i,
    source_data: {
      a: { kg: 0 },
      b: kg == null ? ({} as Record<string, number>) : { kg },
    },
    summary_data: { price: 50 },
  },
}));
const model = buildCropAnalyticsModel({
  crop,
  areas,
  records,
  orderedPeriods: records.map((r) => r.payload.schedule_period),
});
afterEach(() => {
  _resetSystemCache();
  vi.unstubAllGlobals();
});
describe("Harvest overview", () => {
  it("selects seasons at the summary and suppresses comparisons for incomplete harvests", () => {
    const choose = vi.fn();
    const { rerender } = render(
      <SeasonSummary {...model} season="2021" choose={choose} />,
    );
    expect(screen.getByText("20 kg")).toBeVisible();
    expect(screen.getByText("₹1,000")).toBeVisible();
    expect(screen.getByText("+100.0%")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /2022/ }));
    expect(choose).toHaveBeenCalledWith("2022");
    rerender(<SeasonSummary {...model} season="2022" choose={choose} />);
    expect(screen.getByText("1 of 2 areas")).toBeVisible();
    expect(screen.getByText("No comparison")).toBeVisible();
  });
  it("shows all fields, saves just the visibility settings, and restores per-crop choices", async () => {
    let saved = { hidden: { other: ["notes"] } };
    const fetch = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === "PUT")
        saved = JSON.parse(String(init.body)).cropHistoryDisplaySettings;
      return {
        ok: true,
        json: async () => ({ data: { cropHistoryDisplaySettings: saved } }),
      };
    });
    vi.stubGlobal("fetch", fetch);
    const table = (
      <HarvestRecords
        crop={crop}
        areas={areas}
        rows={[
          {
            name: "2021",
            record: records[1].payload,
            period: model.periods[1],
            locked: false,
            draft: false,
          },
        ]}
        download={null}
        open={vi.fn()}
      />
    );
    const { unmount } = render(table);
    expect(await screen.findByText("₹1,000")).toBeVisible();
    expect(screen.getByText("0")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Choose columns" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getAllByRole("checkbox", { checked: true })).toHaveLength(5);
    const saveColumns = () =>
      screen.getByRole("button", { name: "Save columns" });
    expect(saveColumns()).toBeDisabled();
    fireEvent.click(screen.getByLabelText("Price"));
    expect(saveColumns()).toBeEnabled();
    fireEvent.click(screen.getByLabelText("Price"));
    expect(saveColumns()).toBeDisabled();
    fireEvent.click(screen.getByLabelText("Price"));
    fireEvent.click(screen.getByRole("button", { name: "Save columns" }));
    expect(fetch).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(saved).toEqual({
      hidden: { test: ["summary:price"], other: ["notes"] },
    });
    unmount();
    render(table);
    expect(await screen.findByText("₹1,000")).toBeVisible();
    expect(screen.queryByText("50")).toBeNull();
  });
  it.each([
    ["Black Pepper", "pepper"],
    ["Robusta Coffee", "coffee"],
    ["Areca Nut", "areca"],
    ["Coconut", "coconut"],
    ["Cardamom", "cardamom"],
    ["Bell pepper", "generic"],
    ["Tea", "generic"],
  ])("selects local artwork for %s", (name, kind) => {
    expect(cropArt(name)).toBe(kind);
  });
});
