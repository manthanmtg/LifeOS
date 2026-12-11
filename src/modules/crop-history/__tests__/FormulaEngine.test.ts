import { describe, expect, it } from "vitest";
import {
  evaluateAllCalculatedFields,
  type FormulaContext,
} from "../FormulaEngine";

describe("FormulaEngine", () => {
  const baseContext: FormulaContext = {
    areaValues: {
      north: { yield: 100, weight: 2, loss: 10 },
      south: { yield: 40, weight: 1 },
      east: { yield: 0, weight: 0 },
    },
    summaryValues: {
      target: 180,
      penalty: 5,
    },
    calculatedValues: {
      baseRate: 4,
    },
    areaIds: ["north", "south", "east"],
    constants: {
      UNDRIED_TO_BAG_CONVERT: 120,
    },
  };

  it("resolves aggregate functions and arithmetic in-order", () => {
    const result = evaluateAllCalculatedFields(
      [
        { id: "avgYield", formula: "AVG(yield)" },
        { id: "spread", formula: "(SUM(yield) - MIN(yield)) / 2" },
      ],
      baseContext,
    );

    expect(result.avgYield).toBe(46.666666666666664);
    expect(result.spread).toBe(70);
  });

  it("supports weighted average with zero denominator fallback", () => {
    const noWeights: FormulaContext = {
      ...baseContext,
      areaValues: {
        north: { yield: 10, weight: 0 },
        south: { yield: 20, weight: 0 },
      },
      areaIds: ["north", "south"],
    };

    const result = evaluateAllCalculatedFields(
      [{ id: "adjusted", formula: "WEIGHTED_AVG(yield, weight)" }],
      noWeights,
    );

    expect(result.adjusted).toBe(0);
  });

  it("allows calculated field chaining and variable precedence", () => {
    const result = evaluateAllCalculatedFields(
      [
        { id: "totalProduction", formula: "total_yield" },
        {
          id: "targetRatio",
          formula: "(totalProduction - target) / UNDRIED_TO_BAG_CONVERT",
        },
      ],
      baseContext,
    );

    expect(result.totalProduction).toBe(140);
    expect(result.targetRatio).toBeCloseTo(-0.3333333333333333);
  });

  it("reuses prior calculated values for later formulas", () => {
    const result = evaluateAllCalculatedFields(
      [
        { id: "base", formula: "baseRate * 3" },
        { id: "adjusted", formula: "base + penalty" },
      ],
      baseContext,
    );

    expect(result.base).toBe(12);
    expect(result.adjusted).toBe(17);
  });

  it("returns 0 for invalid formulas and bad operations", () => {
    const result = evaluateAllCalculatedFields(
      [
        { id: "badArithmetic", formula: "(SUM(yield) / (" },
        { id: "divideByZero", formula: "10 / 0" },
        { id: "badChars", formula: "__proto__ + 1" },
      ],
      baseContext,
    );

    expect(result.badArithmetic).toBe(0);
    expect(result.divideByZero).toBe(0);
    expect(result.badChars).toBe(0);
  });

  it("supports ROUND helper and MIN/MAX bounds", () => {
    const result = evaluateAllCalculatedFields(
      [
        { id: "minYield", formula: "MIN(yield)" },
        { id: "maxYield", formula: "MAX(yield)" },
        { id: "rounded", formula: "ROUND((maxYield - minYield) / 3, 1)" },
      ],
      baseContext,
    );

    expect(result.minYield).toBe(0);
    expect(result.maxYield).toBe(100);
    expect(result.rounded).toBe(33.3);
  });
});

describe("analytics formula diagnostics", () => {
  it("propagates only referenced missing inputs and preserves real zero", async () => {
    const { evaluateCalculatedFieldsForAnalytics } =
      await import("../FormulaEngine");
    const ctx: FormulaContext = {
      areaIds: ["a", "b"],
      areaValues: { a: { weight: 0 }, b: {} },
      summaryValues: {},
      calculatedValues: {},
      constants: {},
    };
    const result = evaluateCalculatedFieldsForAnalytics(
      [
        { id: "sum", formula: "SUM(weight)" },
        { id: "revenue", formula: "sum * price" },
        { id: "zero", formula: "COUNT() - 2" },
        { id: "dependent", formula: "revenue + 1" },
        { id: "bad", formula: "1 / 0" },
      ],
      ctx,
      ["weight"],
      ["price"],
    );
    expect(result.sum).toMatchObject({ value: 0, status: "partial" });
    expect(result.revenue).toMatchObject({ value: null, status: "missing" });
    expect(result.dependent).toMatchObject({ value: null, status: "missing" });
    expect(result.zero).toMatchObject({ value: 0, status: "recorded" });
    expect(result.bad).toMatchObject({ value: null, status: "invalid" });
  });
});

it("reports missing weights and preserves formula precedence in analytics", async () => {
  const { evaluateCalculatedFieldsForAnalytics } =
    await import("../FormulaEngine");
  const ctx: FormulaContext = {
    areaIds: ["a", "b"],
    areaValues: { a: { amount: 10, weight: 0 }, b: { amount: 20, weight: 0 } },
    summaryValues: { amount: 3 },
    calculatedValues: {},
    constants: { amount: 4 },
  };
  const result = evaluateCalculatedFieldsForAnalytics(
    [
      { id: "weighted", formula: "WEIGHTED_AVG(amount, weight)" },
      { id: "priority", formula: "amount + 1" },
      { id: "independent", formula: "COUNT()" },
    ],
    ctx,
    ["amount", "weight"],
    ["amount"],
  );
  expect(result.weighted).toMatchObject({ value: null, status: "missing" });
  expect(result.priority).toMatchObject({ value: 5, status: "recorded" });
  expect(result.independent).toMatchObject({ value: 2, status: "recorded" });
});

it("tracks the source actually used when an alias collides with a field ID", async () => {
  const { evaluateCalculatedFieldsForAnalytics } =
    await import("../FormulaEngine");
  const ctx: FormulaContext = {
    areaIds: ["a", "b"],
    areaValues: { a: { weight: 5, total_weight: 7 }, b: { total_weight: 8 } },
    summaryValues: {},
    calculatedValues: {},
  };
  const fields = [{ id: "result", formula: "total_weight" }];
  expect(evaluateAllCalculatedFields(fields, ctx).result).toBe(5);
  expect(
    evaluateCalculatedFieldsForAnalytics(
      fields,
      ctx,
      ["weight", "total_weight"],
      [],
    ).result,
  ).toMatchObject({ value: 5, status: "partial", issue: "weight" });
});

it("preserves small recorded values through formulas and chaining", async () => {
  const { evaluateCalculatedFieldsForAnalytics } =
    await import("../FormulaEngine");
  const ctx: FormulaContext = {
    areaIds: ["a"],
    areaValues: { a: { weight: 0.0000001 } },
    summaryValues: {},
    calculatedValues: {},
  };
  const fields = [
    { id: "sum", formula: "SUM(weight)" },
    { id: "double", formula: "sum * 2" },
  ];
  expect(evaluateAllCalculatedFields(fields, ctx).double).toBeCloseTo(
    0.0000002,
    12,
  );
  expect(
    evaluateCalculatedFieldsForAnalytics(fields, ctx, ["weight"], []).double,
  ).toMatchObject({ value: 0.0000002, status: "recorded" });
});

it("rejects malformed or overflowing exponents", async () => {
  const { evaluateCalculatedFieldsForAnalytics } =
    await import("../FormulaEngine");
  const ctx: FormulaContext = {
    areaIds: [],
    areaValues: {},
    summaryValues: {},
    calculatedValues: {},
  };
  const result = evaluateCalculatedFieldsForAnalytics(
    [
      { id: "bad", formula: "1e+" },
      { id: "overflow", formula: "1e999" },
    ],
    ctx,
    [],
    [],
  );
  expect(result.bad).toMatchObject({ value: null, status: "invalid" });
  expect(result.overflow).toMatchObject({ value: null, status: "invalid" });
});
