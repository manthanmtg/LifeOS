import { describe, expect, it } from "vitest";
import {
  CATEGORY_SEED_REV,
  mergeCategorySeeds,
  normalizeExpenseSettings,
} from "../settings-migration";

/** Stored settings already aligned with the current seed revision. */
function migrated(raw: Record<string, unknown>): Record<string, unknown> {
  return { ...raw, defaultsMergedRev: CATEGORY_SEED_REV };
}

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
    const settings = normalizeExpenseSettings(
      migrated({
        categories: ["Food", "Housing", "food"] as never,
      }) as never,
    );
    expect(settings.categories.map((c) => c.name)).toEqual([
      "Food",
      "Housing",
      "Other",
    ]);
    expect(settings.categories[0].subcategories).toEqual([]);
  });

  it("keeps subcategories from the object shape and dedupes them", () => {
    const settings = normalizeExpenseSettings(
      migrated({
        categories: [
          { name: "Food", subcategories: ["Groceries", "Groceries", "Dining"] },
        ],
      }) as never,
    );
    expect(settings.categories[0]).toEqual({
      name: "Food",
      subcategories: ["Groceries", "Dining"],
    });
  });

  it("always keeps an Other category", () => {
    const settings = normalizeExpenseSettings(
      migrated({
        categories: [{ name: "Food", subcategories: [] }],
      }) as never,
    );
    expect(settings.categories.at(-1)?.name).toBe("Other");
  });

  it("normalizes theme, account, currency, format and month start", () => {
    const settings = normalizeExpenseSettings(
      migrated({
        theme: "ops",
        defaultAccount: "Credit Card",
        defaultCurrency: "INR",
        numberFormat: "indian",
        monthStartDay: 25,
      }) as never,
    );
    expect(settings.theme).toBe("ops");
    expect(settings.defaultAccount).toBe("Credit Card");
    expect(settings.defaultCurrency).toBe("INR");
    expect(settings.numberFormat).toBe("indian");
    expect(settings.monthStartDay).toBe(25);
  });

  it("rejects invalid values with safe defaults", () => {
    const settings = normalizeExpenseSettings(
      migrated({
        theme: "neon",
        defaultAccount: "BitCoin",
        defaultCurrency: "XXX",
        monthStartDay: 40,
        monthlyBudget: -5,
        categoryBudgets: { Food: "300" },
      }) as never,
    );
    expect(settings.theme).toBe("calm");
    expect(settings.defaultAccount).toBe("UPI");
    expect(settings.defaultCurrency).toBe("USD");
    expect(settings.monthStartDay).toBe(1);
    expect(settings.monthlyBudget).toBe(0);
    expect(settings.categoryBudgets).toEqual({ Food: 300 });
  });

  it("stamps the current seed revision on every normalize", () => {
    const settings = normalizeExpenseSettings(migrated({}) as never);
    expect(settings.defaultsMergedRev).toBe(CATEGORY_SEED_REV);
  });

  it("defaults to system-timezone mode with income tracking on", () => {
    const settings = normalizeExpenseSettings(migrated({}) as never);
    expect(settings.timezone).toBe("");
    expect(settings.trackIncome).toBe(true);
  });

  it("keeps a valid timezone override and disabled income tracking", () => {
    const settings = normalizeExpenseSettings(
      migrated({ timezone: "Asia/Kolkata", trackIncome: false }) as never,
    );
    expect(settings.timezone).toBe("Asia/Kolkata");
    expect(settings.trackIncome).toBe(false);
  });

  it("drops invalid timezone overrides back to system default", () => {
    const settings = normalizeExpenseSettings(
      migrated({ timezone: "Mars/Olympus" }) as never,
    );
    expect(settings.timezone).toBe("");
  });
});

describe("category seed merge", () => {
  it("appends missing default categories and stamps the revision", () => {
    const settings = normalizeExpenseSettings({
      categories: [{ name: "Food", subcategories: ["Groceries"] }],
    } as never);
    const names = settings.categories.map((c) => c.name);
    expect(names).toContain("Housing");
    expect(names).toContain("Pet Care");
    expect(names.at(-1)).toBe("Other");
    expect(settings.defaultsMergedRev).toBe(CATEGORY_SEED_REV);
  });

  it("unions missing default subcategories into existing categories", () => {
    const settings = normalizeExpenseSettings({
      categories: [{ name: "Food", subcategories: ["Street Food"] }],
    } as never);
    const food = settings.categories.find((c) => c.name === "Food");
    expect(food?.subcategories).toContain("Street Food"); // custom kept
    expect(food?.subcategories).toContain("Groceries"); // default added
    expect(food?.subcategories).toContain("Dining Out");
  });

  it("keeps custom categories, placed before Other", () => {
    const settings = normalizeExpenseSettings({
      categories: [
        { name: "Food", subcategories: [] },
        { name: "Hobby", subcategories: ["Painting"] },
      ],
    } as never);
    const names = settings.categories.map((c) => c.name);
    expect(names).toContain("Hobby");
    expect(names.indexOf("Hobby")).toBeLessThan(names.indexOf("Other"));
    expect(names.at(-1)).toBe("Other");
  });

  it("does not re-merge once the stored revision is current", () => {
    const settings = normalizeExpenseSettings(
      migrated({
        categories: [{ name: "Food", subcategories: ["Snacks"] }],
      }) as never,
    );
    expect(settings.categories.map((c) => c.name)).toEqual(["Food", "Other"]);
    expect(settings.defaultsMergedRev).toBe(CATEGORY_SEED_REV);
  });

  it("mergeCategorySeeds is idempotent", () => {
    const once = mergeCategorySeeds([{ name: "Food", subcategories: [] }]);
    const twice = mergeCategorySeeds(once);
    expect(twice).toEqual(once);
  });
});
