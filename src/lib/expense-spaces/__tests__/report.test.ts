import { describe, expect, it, vi } from "vitest";
import {
  buildExpenseSpaceReport,
  createExpenseSpaceReportFilename,
  formatExpenseReportMoney,
} from "../report";

const space = {
  _id: "space-1",
  payload: {
    space_key: "space-key",
    name: "House Renovation",
    currency: "INR",
    number_format: "indian" as const,
    budget: { amount: 500000, cadence: "total" as const },
    categories: [
      {
        id: "materials",
        name: "Materials",
        is_active: true,
        subcategories: [{ id: "flooring", name: "Flooring", is_active: true }],
      },
    ],
  },
};

const entry = (
  id: string,
  date: string,
  amount: number,
  categoryId = "materials",
) => ({
  _id: id,
  payload: {
    space_key: "space-key",
    amount,
    currency: "INR",
    description: `${id} expense`,
    paid_to: "Acme Supplies",
    category_id: categoryId,
    subcategory_id: categoryId === "materials" ? "flooring" : undefined,
    payment_method: "UPI" as const,
    date,
    tags: [],
  },
});

describe("expense space report model", () => {
  it("includes the full ledger in newest-first order beyond a UI page", () => {
    const entries = Array.from({ length: 31 }, (_, index) =>
      entry(
        `entry-${index}`,
        `2026-08-${String(index + 1).padStart(2, "0")}`,
        index + 1,
      ),
    );

    const report = buildExpenseSpaceReport({
      space,
      entries,
      generatedAt: new Date("2026-10-02T00:00:00.000Z"),
    });

    expect(report.ledger).toHaveLength(31);
    expect(report.ledger[0]).toMatchObject({ id: "entry-30", amount: 31 });
    expect(report.metrics).toMatchObject({ count: 31, total: 496 });
  });

  it("uses historic taxonomy fallbacks and calculates category totals", () => {
    const orphanedEntry = entry(
      "orphan",
      "2026-08-01",
      125,
      "deleted-category",
    );
    orphanedEntry.payload.subcategory_id = "deleted-subcategory";
    const report = buildExpenseSpaceReport({
      space,
      entries: [orphanedEntry],
      generatedAt: new Date("2026-10-02T00:00:00.000Z"),
    });

    expect(report.ledger[0]).toMatchObject({
      category: "Unknown category",
      subcategory: "Unknown subcategory",
    });
    expect(report.categoryBreakdown).toEqual([
      expect.objectContaining({
        name: "Unknown category",
        amount: 125,
        count: 1,
      }),
    ]);
  });

  it("formats Indian money and creates a safe filename", () => {
    const report = buildExpenseSpaceReport({
      space,
      entries: [entry("entry", "2026-08-01", 123456.75)],
      generatedAt: new Date("2026-10-02T00:00:00.000Z"),
    });

    expect(report.ledger[0].formattedAmount).toBe("₹1,23,457");
    expect(
      createExpenseSpaceReportFilename(
        "House / Renovation",
        new Date("2026-10-02"),
      ),
    ).toBe("expense-space-house-renovation-2026-10-02.pdf");
  });

  it("reuses cached Intl.NumberFormat instances across report rows and breakdowns", () => {
    const OriginalNumberFormat = Intl.NumberFormat;
    const numberFormatSpy = vi
      .spyOn(Intl, "NumberFormat")
      .mockImplementation(function (...args) {
        return new OriginalNumberFormat(...args);
      } as typeof Intl.NumberFormat);

    try {
      expect(formatExpenseReportMoney(123456, "USD", "international")).toBe(
        "$123,456",
      );
      expect(formatExpenseReportMoney(7890, "USD", "international")).toBe(
        "$7,890",
      );
      expect(numberFormatSpy).toHaveBeenCalledTimes(1);

      const report = buildExpenseSpaceReport({
        space: {
          ...space,
          payload: {
            ...space.payload,
            currency: "USD",
            number_format: "international",
          },
        },
        entries: Array.from({ length: 10 }, (_, index) =>
          entry(`cached-${index}`, `2026-08-0${(index % 9) + 1}`, index + 100),
        ),
        generatedAt: new Date("2026-10-02T00:00:00.000Z"),
      });

      expect(report.ledger).toHaveLength(10);
      expect(numberFormatSpy).toHaveBeenCalledTimes(1);
    } finally {
      numberFormatSpy.mockRestore();
    }
  });
});
