import { describe, expect, it } from "vitest";
import {
  aggregateSourceValues,
  readRecordedNumber,
} from "../lib/source-aggregates";

const field = { id: "weight", name: "Weight", type: "number" as const };

describe("source aggregates", () => {
  it("counts recorded zeros and numeric strings but excludes blanks and nonfinite values", () => {
    const data = {
      a: { weight: 0 },
      b: { weight: "12" },
      c: { weight: " " },
      d: { weight: Infinity },
    };
    expect(aggregateSourceValues(field, ["a", "b", "c", "d"], data)).toEqual({
      value: 12,
      recorded: 2,
      total: 4,
    });
    expect(
      aggregateSourceValues(
        { ...field, totalsAggregation: "average" },
        ["a", "b", "c", "d"],
        data,
      ).value,
    ).toBe(6);
    expect(readRecordedNumber(null)).toBeNull();
  });
  it("reports no value when nothing is recorded", () => {
    expect(aggregateSourceValues(field, ["a"], {})).toEqual({
      value: null,
      recorded: 0,
      total: 1,
    });
  });
});
