import { describe, expect, it } from "vitest";
import { CropHistorySchema } from "../schemas";

describe("CropHistorySchema numeric cells", () => {
  const base = { crop_id: "crop", schedule_period: "2026" };

  it("accepts numbers and numeric strings in both maps", () => {
    const result = CropHistorySchema.parse({
      ...base,
      source_data: { source: { yield: "12.5" } },
      summary_data: { total: 12.5 },
    });
    expect(result.source_data.source.yield).toBe(12.5);
    expect(result.summary_data.total).toBe(12.5);
  });

  it("preserves empty spreadsheet cells while rejecting whitespace-only values", () => {
    expect(
      CropHistorySchema.parse({ ...base, summary_data: { total: "" } })
        .summary_data.total,
    ).toBe(0);
    expect(
      CropHistorySchema.safeParse({
        ...base,
        source_data: { source: { yield: "  " } },
      }).success,
    ).toBe(false);
    expect(
      CropHistorySchema.safeParse({ ...base, summary_data: { total: "\t" } })
        .success,
    ).toBe(false);
  });

  it("accepts decimal notation and rejects non-decimal JavaScript literals", () => {
    expect(
      CropHistorySchema.parse({ ...base, summary_data: { total: " -1.2e2 " } })
        .summary_data.total,
    ).toBe(-120);
    for (const value of ["0x10", "0b10", "0o10"]) {
      expect(
        CropHistorySchema.safeParse({ ...base, summary_data: { total: value } })
          .success,
      ).toBe(false);
    }
  });

  it.each([[null], [true], [false], [[]], [[1]], [{}]])(
    "rejects non-numeric input %j in either map",
    (value) => {
      expect(
        CropHistorySchema.safeParse({
          ...base,
          source_data: { source: { yield: value } },
        }).success,
      ).toBe(false);
      expect(
        CropHistorySchema.safeParse({ ...base, summary_data: { total: value } })
          .success,
      ).toBe(false);
    },
  );
});
