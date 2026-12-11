import { describe, expect, it } from "vitest";
import type { CropConfig, CropRecord } from "../AdminView";
import { buildCropAnalyticsModel } from "../lib/analytics-data";
import { deltaText, formatMetric } from "../lib/analytics-format";

const crop: CropConfig = {
  id: "coffee",
  name: "Coffee",
  scheduleType: "yearly",
  sourceFields: [
    {
      id: "weight",
      name: "Weight",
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
      formula: "SUM(weight) * price",
      format: "currency",
    },
    {
      id: "dependent",
      name: "Dependent",
      formula: "income + 1",
      format: "number",
    },
  ],
  analyticsConfig: { yieldFieldId: "weight", revenueFieldId: "income" },
};
const record = (
  period: string,
  source_data: CropRecord["payload"]["source_data"],
  summary_data: CropRecord["payload"]["summary_data"] = {},
): CropRecord => ({
  _id: period,
  created_at: "",
  payload: {
    crop_id: "coffee",
    schedule_period: period,
    source_data,
    summary_data,
  },
});
const areas = [
  { id: "a", name: "North" },
  { id: "b", name: "South" },
];

describe("crop analytics model", () => {
  it("preserves ordering and separates missing, zero, partial and chained calculations", () => {
    const records = [
      record("older", { a: { weight: 0 }, b: { weight: 10 } }, { price: 2 }),
      record("newer", { a: { weight: 5 } }),
    ];
    const m = buildCropAnalyticsModel({
      crop,
      areas,
      records,
      orderedPeriods: ["newer", "older"],
    });
    expect(m.periods.map((p) => p.label)).toEqual(["newer", "older"]);
    expect(m.periods[0].cells.get("source:weight")).toMatchObject({
      value: 5,
      status: "partial",
      recorded: 1,
      total: 2,
    });
    expect(m.periods[0].cells.get("calculated:income")).toMatchObject({
      value: null,
      status: "missing",
    });
    expect(m.periods[0].cells.get("calculated:dependent")).toMatchObject({
      value: null,
      status: "missing",
    });
    expect(m.periods[1].cells.get("source:weight")?.value).toBe(5);
    expect(m.periods[1].cells.get("calculated:income")?.value).toBe(20);
    expect(m.periods[1].areas.get("a\0weight")?.value).toBe(0);
  });
  it("marks duplicates unavailable and formats comparisons", () => {
    const m = buildCropAnalyticsModel({
      crop,
      areas,
      records: [record("x", {}), record("x", {})],
      orderedPeriods: ["x"],
    });
    expect(m.periods[0].duplicate).toBe(true);
    expect(m.periods[0].cells.get("source:weight")).toMatchObject({
      value: null,
      status: "duplicate",
    });
    const metric = m.metrics[0];
    expect(formatMetric(1250000, metric)).toBe("12,50,000 kg");
    expect(
      deltaText(
        { value: 0, status: "recorded" },
        { value: 0, status: "recorded" },
        metric,
      ),
    ).toBe("No change");
    expect(
      deltaText(
        { value: 5, status: "partial" },
        { value: 1, status: "recorded" },
        metric,
      ),
    ).toContain("unavailable");
  });
});

it("keeps colliding names distinct and reports corrupt inputs", () => {
  const duplicateNames: CropConfig = {
    ...crop,
    summaryFields: [
      { id: "price", name: "Weight", type: "number", unit: "kg" },
    ],
  };
  const broken = record(
    "x",
    { a: { weight: Number.NaN }, b: { weight: 2 } },
    { price: 3 },
  );
  const model = buildCropAnalyticsModel({
    crop: duplicateNames,
    areas,
    records: [broken],
    orderedPeriods: ["x"],
  });
  expect(model.metrics.slice(0, 2).map((m) => m.name)).toEqual([
    "Weight (kg) (weight)",
    "Weight (kg) (price)",
  ]);
  expect(model.periods[0].cells.get("source:weight")).toMatchObject({
    value: null,
    status: "invalid",
  });
  expect(model.periods[0].cells.get("calculated:income")).toMatchObject({
    value: null,
    status: "invalid",
  });
});

it("builds a bounded, ordered model for a long history and many areas", () => {
  const manyAreas = Array.from({ length: 50 }, (_, i) => ({
    id: `area${i}`,
    name: `Area ${i}`,
  }));
  const records = Array.from({ length: 120 }, (_, i) =>
    record(
      `period-${String(i).padStart(3, "0")}`,
      Object.fromEntries(
        manyAreas.map((area, n) => [area.id, { weight: n + i }]),
      ),
    ),
  );
  const orderedPeriods = records
    .map((r) => r.payload.schedule_period)
    .reverse();
  const result = buildCropAnalyticsModel({
    crop,
    areas: manyAreas,
    records,
    orderedPeriods,
  });
  expect(result.periods.map((p) => p.label)).toEqual(orderedPeriods);
  expect(result.periods[0].cells.get("source:weight")).toMatchObject({
    value: 143.5,
    recorded: 50,
    total: 50,
    status: "recorded",
  });
  expect(result.periods[119].areas.get("area49\0weight")?.value).toBe(49);
  expect(formatMetric(0.0000000000001, result.metrics[0])).not.toBe("0 kg");
});

it("distinguishes identical labels and IDs across metric groups", () => {
  const collision: CropConfig = {
    ...crop,
    summaryFields: [
      { id: "weight", name: "Weight", type: "number", unit: "kg" },
    ],
  };
  const model = buildCropAnalyticsModel({
    crop: collision,
    areas,
    records: [record("x", { a: { weight: 1 } }, { weight: 2 })],
    orderedPeriods: ["x"],
  });
  expect(model.metrics[0].name).toContain("area rollup");
  expect(model.metrics[1].name).toContain("period input");
  expect(model.periods[0].cells.get("source:weight")?.value).toBe(1);
  expect(model.periods[0].cells.get("summary:weight")?.value).toBe(2);
});

it("does not repeat the rupee symbol in currency units", () => {
  const metric = {
    key: "calculated:rate",
    id: "rate",
    name: "Rate",
    group: "calculated" as const,
    format: "currency" as const,
    unit: "₹/kg",
  };
  expect(formatMetric(125, metric)).toBe("₹125/kg");
});

it("keeps small chart ticks distinct from zero and includes currency or percentage symbols", async () => {
  const { formatAxisTick } = await import("../lib/analytics-format");
  const metric = {
    key: "source:a",
    id: "a",
    name: "Amount",
    group: "source" as const,
    format: "number" as const,
  };
  expect(formatAxisTick(0.0000001, metric)).not.toBe("0");
  expect(formatAxisTick(0.001, metric)).not.toBe("0");
  expect(formatAxisTick(0.12, metric)).not.toBe(formatAxisTick(0.11, metric));
  expect(formatAxisTick(1e308, metric).length).toBeLessThan(12);
  expect(formatAxisTick(-125000, { ...metric, format: "currency" })).toContain(
    "₹",
  );
  expect(formatAxisTick(25, { ...metric, unit: "%" })).toBe("25%");
});

it("marks overflowing aggregates and changes unavailable", () => {
  const m = buildCropAnalyticsModel({
    crop,
    areas,
    records: [record("x", { a: { weight: 1e308 }, b: { weight: 1e308 } })],
    orderedPeriods: ["x"],
  });
  expect(m.periods[0].cells.get("source:weight")).toMatchObject({
    value: null,
    status: "invalid",
  });
  expect(
    deltaText(
      { value: 1e308, status: "recorded" },
      { value: -1e308, status: "recorded" },
      m.metrics[0],
    ),
  ).toContain("unavailable");
});

it("does not round a small nonzero relative change to zero", () => {
  const metric = {
    key: "source:weight",
    id: "weight",
    name: "Weight",
    unit: "kg",
    group: "source" as const,
    format: "number" as const,
  };
  const text = deltaText(
    { value: 100.001, status: "recorded" },
    { value: 100, status: "recorded" },
    metric,
  );
  expect(text).toContain("0.001%");
});
