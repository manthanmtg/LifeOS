import { render, screen } from "@testing-library/react";
import { it, expect } from "vitest";
import type { CropConfig } from "../AdminView";
import {
  sharedPeriod,
  sameCoverage,
  difference,
  yieldField,
} from "../lib/shared-view";
import { SharedCropHistoryEasyRead } from "../components/SharedCropHistoryEasyRead";
import { SharedCropHistorySpreadsheet } from "../components/SharedCropHistorySpreadsheet";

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
  expect(screen.getByText("View 2025")).toHaveAttribute(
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
  expect(screen.getByText("Open Easy Read")).toHaveAttribute(
    "href",
    "/example/easy?crop=one&season=2025",
  );
  expect(screen.queryByText("Notes")).toBeNull();
});
