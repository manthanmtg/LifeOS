import { describe, expect, it } from "vitest";
import type { CropConfig } from "../AdminView";
import { calculatePeriod } from "../lib/period-values";

describe("calculatePeriod", () => {
  it("uses configured constants before a period has saved data", () => {
    const crop: CropConfig = {
      id: "rice",
      name: "Rice",
      scheduleType: "yearly",
      sourceFields: [],
      summaryFields: [],
      calculatedFields: [
        { id: "rate", name: "Rate", formula: "BAG * 2", format: "number" },
      ],
      constants: [{ id: "BAG", name: "Bag size", value: 120 }],
    };

    expect(calculatePeriod(crop, ["north"]).rate).toBe(240);
    expect(
      calculatePeriod(crop, ["north"], { source_data: {}, summary_data: {} })
        .rate,
    ).toBe(240);
  });
});
