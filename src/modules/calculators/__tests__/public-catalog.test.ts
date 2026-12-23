import { describe, expect, it, vi } from "vitest";
import { getPublicCalculatorIds } from "../public-catalog";

const { findOne } = vi.hoisted(() => ({ findOne: vi.fn() }));
vi.mock("@/lib/mongodb", () => ({
  getDb: async () => ({ collection: () => ({ findOne }) }),
}));

describe("Public calculator settings", () => {
  it("only passes known IDs allowed by both settings to visitors", async () => {
    findOne.mockResolvedValueOnce({
      calculatorsSettings: {
        enabledCategories: { debt: false },
        enabledCalculators: { sip: false, emi: true, unknown: true },
        extra: "admin-only",
      },
    });
    const ids = await getPublicCalculatorIds();
    expect(ids).toContain("step-up-sip");
    expect(ids).not.toContain("emi");
    expect(ids).not.toContain("sip");
    expect(ids).not.toContain("unknown");
    expect(ids).toHaveLength(23);
  });

  it("defaults to the full catalog for an unconfigured module", async () => {
    findOne.mockResolvedValueOnce({});
    expect(await getPublicCalculatorIds()).toHaveLength(28);
  });
});
