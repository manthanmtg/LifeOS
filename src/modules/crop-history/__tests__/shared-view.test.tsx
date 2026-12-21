import { act, fireEvent, render, screen } from "@testing-library/react";
import { it, expect, vi } from "vitest";
import { routerMocks } from "@/test/mocks/navigation";
import type { CropConfig } from "../AdminView";
import {
  sharedPeriod,
  sameCoverage,
  difference,
  compactDifference,
  yieldField,
} from "../lib/shared-view";
import { SharedCropHistoryEasyRead } from "../components/SharedCropHistoryEasyRead";
import { SharedCropHistoryAnalytics } from "../components/SharedCropHistoryAnalytics";
import { SharedCropHistorySpreadsheet } from "../components/SharedCropHistorySpreadsheet";
import { SharedCropNavigation } from "../components/SharedCropNavigation";
import {
  ReportBodySkeleton,
  SharedCropReportShell,
} from "../components/SharedCropReportShell";

const crop: CropConfig = {
  id: "secret",
  name: "Coffee",
  scheduleType: "yearly",
  sourceFields: [
    {
      id: "w",
      name: "YIELD",
      type: "number",
      unit: "kg",
      totalsAggregation: "average",
    },
  ],
  summaryFields: [{ id: "price", name: "Price", type: "number" }],
  calculatedFields: [
    {
      id: "income",
      name: "Income",
      format: "currency",
      formula: "SUM(w)*price",
    },
  ],
  constants: [{ id: "secretConstant", name: "hidden", value: 22 }],
};
const areas = [
  { id: "x", name: "North" },
  { id: "y", name: "South" },
];
function period(label: string, x?: number, y?: number, notes = false) {
  return sharedPeriod(
    crop,
    areas,
    label,
    {
      source_data: {
        x: x == null ? {} : { w: x },
        y: y == null ? {} : { w: y },
      },
      summary_data: { price: 1000 },
      notes: "secret note",
    },
    notes,
  );
}
it("counts recorded zero, preserves blanks and uses the spreadsheet formula context", () => {
  const p = period("2026", 0, 250);
  expect(p.yield).toMatchObject({ display: "125 kg", recorded: 2 });
  expect(p.calculated[0].display).toBe("₹2,50,000");
  expect(JSON.stringify(p)).not.toMatch(/secret|SUM/);
  expect(period("2026").yield?.display).toBeNull();
  expect(period("2026", 0).yield?.display).toBe("0 kg");
  expect(period("2026", 0, 0, true).notes).toBe("secret note");
  expect(sameCoverage(period("a", 0), period("b", undefined, 0))).toBe(false);
  expect(difference(period("a", 10.03).yield, period("b", 10).yield, "b")).toBe(
    "Same yield as b",
  );
  expect(
    compactDifference(period("a", 150).yield, period("b", 100).yield),
  ).toEqual({
    direction: "up",
    text: "+50 kg",
  });
  expect(
    compactDifference(period("a", 80).yield, period("b", 100).yield),
  ).toEqual({
    direction: "down",
    text: "−20 kg",
  });
  expect(
    compactDifference(period("a", 10.03).yield, period("b", 10).yield),
  ).toEqual({
    direction: "same",
    text: "Same",
  });
  expect(
    yieldField({
      ...crop,
      sourceFields: [{ id: "w", type: "number", name: "Price" }],
    }),
  ).toBeUndefined();
});
const report = {
  choices: [
    { key: "one", name: "Coffee", count: 2 },
    { key: "two", name: "Tea", count: 1 },
  ],
  cropKey: "one",
  name: "Coffee",
  periods: [period("2026", 710, 530), period("2025", 580, 520)],
  labels: ["2026", "2025"],
  missing: false,
  chronological: true,
};
it("shows the comparison on entry and reverses it in one link", () => {
  const { rerender } = render(
    <SharedCropHistoryEasyRead base="/example" report={report} />,
  );
  expect(screen.getByText("Average yield per area for 2026")).toBeVisible();
  expect(screen.getByText("70 kg more than 2025")).toBeVisible();
  expect(screen.getByRole("link", { name: "View 2025" })).toHaveAttribute(
    "href",
    "?crop=one&season=2025&compare=2026",
  );
  expect(
    screen.getByLabelText("Compare with").querySelectorAll("option"),
  ).toHaveLength(2);
  rerender(
    <SharedCropHistoryEasyRead
      base="/example"
      report={{ ...report, periods: [period("2026", 620), report.periods[1]] }}
    />,
  );
  expect(screen.getByText(/Some areas are missing/)).toBeVisible();
  expect(screen.queryByText("70 kg more than 2025")).toBeNull();
});
it("renders a labelled table with notes only by consent", () => {
  render(<SharedCropHistorySpreadsheet base="/example" report={report} />);
  expect(
    screen.getByRole("region", { name: "Crop history table" }),
  ).toHaveAttribute("tabindex", "0");
  expect(screen.getByRole("link", { name: "Easy Read" })).toHaveAttribute(
    "href",
    "/example/easy?crop=one&season=2025",
  );
  expect(screen.getByRole("link", { name: "Analytics" })).toHaveAttribute(
    "href",
    "/example/analytics?crop=one",
  );
  expect(screen.queryByText("Notes")).toBeNull();
});
it("provides header view switching, step navigation, inline area deltas, and visible summary", () => {
  const { container } = render(
    <SharedCropHistoryEasyRead
      base="/example"
      report={{
        ...report,
        periods: [
          period("2026", 500, 500, true),
          period("2025", 580, 520, true),
        ],
      }}
    />,
  );
  expect(screen.getByRole("link", { name: "Spreadsheet" })).toHaveAttribute(
    "href",
    "/example?crop=one&through=2026",
  );
  expect(
    screen.getByRole("link", { name: "Older season: 2025" }),
  ).toHaveAttribute("href", "?crop=one&season=2025");
  expect(screen.getByText("50 kg less than 2025")).toBeVisible();
  expect(container.querySelector('[data-change="down"]')).not.toBeNull();
  expect(screen.getByText("−80 kg")).toBeVisible();
  expect(screen.getByText("−20 kg")).toBeVisible();
  expect(screen.getByText("Season summary")).toBeVisible();
  expect(screen.getByText("Income")).toBeVisible();
  expect(screen.getByText("secret note")).toBeVisible();
});
it("auto-submits crop and season selects when changed", () => {
  const manyChoices = Array.from({ length: 7 }, (_, i) => ({
    key: `c${i + 1}`,
    name: `Crop ${i + 1}`,
    count: i + 1,
  }));
  const submitSpy = vi
    .spyOn(HTMLFormElement.prototype, "requestSubmit")
    .mockImplementation(() => {});
  render(
    <SharedCropNavigation
      report={{ ...report, choices: manyChoices, cropKey: "c1" }}
    />,
  );
  const select = screen.getByLabelText("Crop");
  fireEvent.change(select, { target: { value: "c2" } });
  expect(submitSpy).toHaveBeenCalledTimes(1);
  submitSpy.mockRestore();
});
it("uses soft navigation for view switching, season changes, and skeleton loading states", async () => {
  const { container, rerender } = render(
    <SharedCropHistoryEasyRead base="/example" report={report} />,
  );
  const switcher = container.querySelector('[data-views=""]');
  expect(switcher).toHaveAttribute("data-active-view", "easy");

  fireEvent.click(screen.getByRole("link", { name: "Spreadsheet" }));
  expect(routerMocks.push).toHaveBeenLastCalledWith(
    "/example?crop=one&through=2026",
  );

  // When the Spreadsheet route mounts within the slide window, it starts from Easy Read and glides over.
  const rafQueue: FrameRequestCallback[] = [];
  const rafSpy = vi
    .spyOn(window, "requestAnimationFrame")
    .mockImplementation((cb) => {
      rafQueue.push(cb);
      return rafQueue.length;
    });
  rerender(<SharedCropHistorySpreadsheet base="/example" report={report} />);
  expect(container.querySelector('[data-views=""]')).toHaveAttribute(
    "data-active-view",
    "easy",
  );
  act(() => {
    for (const cb of rafQueue) cb(performance.now());
  });
  expect(container.querySelector('[data-views=""]')).toHaveAttribute(
    "data-active-view",
    "spreadsheet",
  );
  rafSpy.mockRestore();

  fireEvent.click(screen.getByRole("link", { name: "Easy Read" }));
  expect(routerMocks.push).toHaveBeenLastCalledWith(
    "/example/easy?crop=one&season=2025",
  );

  rerender(<SharedCropHistoryEasyRead base="/example" report={report} />);
  fireEvent.change(screen.getByLabelText("Season"), {
    target: { value: "2025" },
  });
  expect(routerMocks.push).toHaveBeenLastCalledWith("/?crop=one&season=2025");

  // Skeleton views render clear status labels for Easy Read, Analytics, and Spreadsheet transitions.
  const { rerender: rerenderSkeleton } = render(
    <ReportBodySkeleton mode="spreadsheet" hasCrops />,
  );
  expect(
    screen.getByRole("status", { name: "Loading spreadsheet view" }),
  ).toBeVisible();
  rerenderSkeleton(<ReportBodySkeleton mode="analytics" hasCrops />);
  expect(
    screen.getByRole("status", { name: "Loading Analytics view" }),
  ).toBeVisible();
  rerenderSkeleton(<ReportBodySkeleton mode="easy" hasCrops />);
  expect(
    screen.getByRole("status", { name: "Loading Easy Read view" }),
  ).toBeVisible();

  render(
    <SharedCropReportShell active="easy" hasCrops header={<div>Header</div>}>
      <div>Loaded body</div>
    </SharedCropReportShell>,
  );
  expect(screen.getByText("Loaded body")).toBeVisible();
});
it("renders shared analytics with season counter, metric switcher, and graphs", () => {
  const analyticsReport = {
    ...report,
    labels: ["2026", "2025", "2024", "2023", "2022", "2021"],
    periods: [
      period("2022", 400, 420),
      period("2023", 450, 450),
      period("2024", 500, 480),
      period("2025", 580, 520),
      period("2026", 710, 530),
    ],
  };
  const { container } = render(
    <SharedCropHistoryAnalytics base="/example" report={analyticsReport} />,
  );
  expect(container.querySelector('[data-views=""]')).toHaveAttribute(
    "data-active-view",
    "analytics",
  );
  expect(screen.getByText("Seasons in view")).toBeVisible();
  expect(
    screen.getByRole("link", { name: "Show fewer seasons" }),
  ).toHaveAttribute("href", "?crop=one&seasons=4");
  expect(
    screen.getByRole("link", { name: "Show more seasons" }),
  ).toHaveAttribute("href", "?crop=one&seasons=6");
  expect(screen.getByText("5-season average")).toBeVisible();
  expect(screen.getByText("YIELD trend")).toBeVisible();
  expect(screen.getByText("Season-to-season change")).toBeVisible();
  expect(screen.getByText("Area comparison")).toBeVisible();

  // Switching metric updates the trend chart title.
  fireEvent.click(screen.getByRole("button", { name: "Income" }));
  expect(screen.getByText("Income trend")).toBeVisible();

  // Clicking decrease counter routes via soft navigation.
  fireEvent.click(screen.getByRole("link", { name: "Show fewer seasons" }));
  expect(routerMocks.push).toHaveBeenLastCalledWith("/?crop=one&seasons=4");
});

it("keeps the first season selected across the spreadsheet and Easy Read", () => {
  const labels = ["2021", "2022", "2023", "2024", "2025"];
  const { container } = render(
    <SharedCropHistorySpreadsheet
      base="/example"
      selectedSeason="2021"
      report={{
        ...report,
        labels,
        chronological: false,
        periods: labels.slice(0, 4).map((label) => period(label, 0, 150)),
      }}
    />,
  );
  expect(screen.getByLabelText("Go to season")).toHaveValue("2021");
  expect(screen.getByRole("link", { name: "Easy Read" })).toHaveAttribute(
    "href",
    "/example/easy?crop=one&season=2021",
  );
  expect(
    screen.getByRole("link", { name: "Next period: 2022" }),
  ).toHaveAttribute("href", "?crop=one&through=2022");
  expect(
    screen.getByRole("link", { name: "Open 2023 in Easy Read" }),
  ).toHaveAttribute("href", "/example/easy?crop=one&season=2023");
  expect(
    screen.getByRole("checkbox", { name: "All 4 columns" }),
  ).not.toBeChecked();
  expect(
    Array.from(container.querySelectorAll("thead [data-column]"), (el) =>
      el.getAttribute("data-column"),
    ),
  ).toEqual(["selected", "adjacent", "extra", "extra"]);
  expect(container.textContent).not.toContain("secret note");
});

it("keeps zero and missing area values distinct and skips bars for negative values", () => {
  const { container, rerender } = render(
    <SharedCropHistoryEasyRead
      base="/example"
      report={{ ...report, periods: [period("2026", 0, 120)] }}
    />,
  );
  const bars = () =>
    container.querySelectorAll("[data-area-item] [data-bar] span");
  expect(bars()).toHaveLength(2);
  expect(bars()[0]).toHaveStyle({ width: "0%" });
  rerender(
    <SharedCropHistoryEasyRead
      base="/example"
      report={{ ...report, periods: [period("2026", undefined, 120)] }}
    />,
  );
  expect(bars()).toHaveLength(1);
  expect(screen.getByText("No yield recorded")).toBeVisible();
  rerender(
    <SharedCropHistoryEasyRead
      base="/example"
      report={{ ...report, periods: [period("2026", -20, 120)] }}
    />,
  );
  expect(bars()).toHaveLength(0);
});
