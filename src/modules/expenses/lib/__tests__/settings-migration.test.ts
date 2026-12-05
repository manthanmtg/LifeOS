import { describe, expect, it } from "vitest";
import { normalizeExpenseSettings } from "../settings-migration";

describe("normalizeExpenseSettings", () => {
  it("returns full defaults for empty input", () => {
    const settings = normalizeExpenseSettings(undefined);
    expect(settings.theme).toBe("calm");
    expect(settings.monthStartDay).toBe(1);
    expect(settings.defaultAccount).toBe("UPI");
    expect(settings.categories.length).toBeGreaterThan(0);
    expect(settings.categoryBudgets).toEqual({});
  });

  it("migrates legacy flat string categories", () => {
    const settings = normalizeExpenseSettings({
      categories: ["Food", "Housing", "food"] as never,
    } as never);
    expect(settings.categories.map((c) => c.name)).toEqual(["Food", "Housing", "Other"]);
    expect(settings.categories[0].subcategories).toEqual([]);
  });

  it("keeps subcategories from the object shape and dedupes them", () => {
    const settings = normalizeExpenseSettings({
      categories: [
        { name: "Food", subcategories: ["Groceries", "Groceries", "Dining"] },
      ],
    } as never);
    expect(settings.categories[0]).toEqual({
      name: "Food",
      subcategories: ["Groceries", "Dining"],
    });
  });

  it("always keeps an Other category", () => {
    const settings = normalizeExpenseSettings({
      categories: [{ name: "Food", subcategories: [] }],
    } as never);
    expect(settings.categories.at(-1)?.name).toBe("Other");
  });

  it("normalizes theme, account, currency, format and month start", () => {
    const settings = normalizeExpenseSettings({
      theme: "ops",
      defaultAccount: "Credit Card",
      defaultCurrency: "INR",
      numberFormat: "indian",
      monthStartDay: 25,
    } as never);
    expect(settings.theme).toBe("ops");
    expect(settings.defaultAccount).toBe("Credit Card");
    expect(settings.defaultCurrency).toBe("INR");
    expect(settings.numberFormat).toBe("indian");
    expect(settings.monthStartDay).toBe(25);
  });

  it("rejects invalid values with safe defaults", () => {
    const settings = normalizeExpenseSettings({
      theme: "neon",
      defaultAccount: "BitCoin",
      defaultCurrency: "XXX",
      monthStartDay: 40,
      monthlyBudget: -5,
      categoryBudgets: { Food: "300" },
    } as never);
    expect(settings.theme).toBe("calm");
    expect(settings.defaultAccount).toBe("UPI");
    expect(settings.defaultCurrency).toBe("USD");
    expect(settings.monthStartDay).toBe(1);
    expect(settings.monthlyBudget).toBe(0);
    expect(settings.categoryBudgets).toEqual({ Food: 300 });
  });
});
