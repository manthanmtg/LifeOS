import { it, expect } from "vitest";
import { selectPeriods, spreadsheetOrder } from "../lib/saved-periods";
import type { CropConfig } from "../AdminView";

it.each([
  ["yearly", "2026", "2025", "2023"],
  ["yearly", "2026–27", "2025-2026", "2023–24"],
  ["quarterly", "2026 Q3", "2025-Q3", "2023 Q3"],
  ["half-yearly", "2026-H2", "2025 H2", "2023 H2"],
  ["monthly", "2026-12", "2025-12", "2023-12"],
] as const)(
  "orders %s by date and falls back to earlier matching slots",
  (scheduleType, a, b, c) => {
    const crop = { scheduleType, periodOrder: [a, b, c] };
    expect(selectPeriods(crop, [c, a, b], true, {}).selected).toEqual([a, b]);
    expect(selectPeriods(crop, [c, a], true, {}).selected).toEqual([a, c]);
    expect(
      selectPeriods(crop, [a, b, c], true, { season: b, compare: "" }).selected,
    ).toEqual([b]);
    expect(
      selectPeriods(crop, [a, b, c], true, { season: b, compare: b }).selected,
    ).toEqual([b, c]);
  },
);
it("keeps mixed and ambiguous seasons manual", () => {
  for (const [scheduleType, labels] of [
    ["custom", ["2025", "2026"]],
    ["yearly", ["2025", "2026-28"]],
    ["yearly", ["2024-25", "2024–2025"]],
    ["monthly", ["2025-13", "2026-12"]],
    ["quarterly", ["2026 Q2", "2025 Q2 old"]],
  ] as [CropConfig["scheduleType"], string[]][]) {
    const crop = { scheduleType, periodOrder: labels };
    expect(selectPeriods(crop, labels, true, {})).toMatchObject({
      chronological: false,
      selected: [labels[1]],
    });
    expect(
      selectPeriods(crop, labels, true, { compare: labels[0] }).selected,
    ).toEqual([labels[1], labels[0]]);
  }
  expect(
    selectPeriods({ scheduleType: "monthly" }, ["2025-01", "2026-03"], true, {})
      .selected,
  ).toEqual(["2026-03"]);
});
it("uses saved order and bounds a spreadsheet window", () => {
  const labels = ["A", "A", "B", "C", "D", "E", "F"];
  const crop = { scheduleType: "custom" as const, periodOrder: ["C", "B"] };
  expect(spreadsheetOrder(labels, crop.periodOrder)).toEqual([
    "C",
    "B",
    "A",
    "D",
    "E",
    "F",
  ]);
  expect(
    selectPeriods(crop, labels, false, { through: "removed" }),
  ).toMatchObject({ missing: true, selected: ["A", "D", "E", "F"] });
  expect(selectPeriods(crop, labels, false, { through: "E" }).selected).toEqual(
    ["B", "A", "D", "E"],
  );
});
it("selects chronological windows for analytics with default 5 and bounds", () => {
  const years = ["2020", "2021", "2022", "2023", "2024", "2025", "2026"];
  const crop = { scheduleType: "yearly" as const };
  expect(selectPeriods(crop, years, "analytics", {}).selected).toEqual([
    "2022",
    "2023",
    "2024",
    "2025",
    "2026",
  ]);
  expect(
    selectPeriods(crop, years, "analytics", { seasons: "3" }).selected,
  ).toEqual(["2024", "2025", "2026"]);
  expect(
    selectPeriods(crop, years, "analytics", { seasons: "99" }).selected,
  ).toEqual(years);
  expect(
    selectPeriods(crop, years, "analytics", { seasons: "0" }).selected,
  ).toEqual(["2022", "2023", "2024", "2025", "2026"]);
  expect(
    selectPeriods(crop, years, "analytics", { seasons: "1" }).selected,
  ).toEqual(["2026"]);
});
