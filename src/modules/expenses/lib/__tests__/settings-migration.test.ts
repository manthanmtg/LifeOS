import { describe, expect, it } from "vitest";
import {
  CATEGORY_SEED_REV,
  canonicalExpenseCategory,
  canonicalExpenseSubcategory,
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
    expect(names).toContain("Family & Pets");
    expect(names).toContain("Income");
    expect(names.at(-1)).toBe("Other");
    expect(settings.defaultsMergedRev).toBe(CATEGORY_SEED_REV);
  });

  it("unions missing default subcategories into existing categories", () => {
    const settings = normalizeExpenseSettings({
      categories: [
        {
          name: "Food",
          subcategories: ["Street Food", "Coffee & Tea", "Coffee & Snacks"],
        },
      ],
    } as never);
    const food = settings.categories.find((c) => c.name === "Food");
    expect(food?.subcategories).toContain("Street Food"); // custom kept
    expect(food?.subcategories).toContain("Groceries"); // default added
    expect(food?.subcategories).toContain("Dining Out");
    expect(food?.subcategories).toContain("Snacks");
    expect(food?.subcategories).toContain("Drinks");
    expect(food?.subcategories).not.toContain("Coffee & Tea"); // superseded default replaced
    expect(food?.subcategories).not.toContain("Coffee & Snacks"); // superseded default replaced
  });

  it("migrates rev-3 Food Coffee & Snacks to Snacks and Drinks", () => {
    const settings = normalizeExpenseSettings({
      defaultsMergedRev: 3,
      categories: [
        {
          name: "Food",
          subcategories: [
            "Groceries",
            "Dining Out",
            "Delivery",
            "Coffee & Snacks",
          ],
        },
      ],
    } as never);
    const food = settings.categories.find((c) => c.name === "Food");
    expect(food?.subcategories).toEqual([
      "Groceries",
      "Dining Out",
      "Delivery",
      "Snacks",
      "Drinks",
    ]);
    expect(settings.defaultsMergedRev).toBe(CATEGORY_SEED_REV);
  });

  it("consolidates legacy rev-2 categories and category budgets while preserving custom subcategories", () => {
    const settings = normalizeExpenseSettings({
      defaultsMergedRev: 2,
      categories: [
        { name: "Housing", subcategories: ["Rent", "Repairs", "Property Tax"] },
        { name: "Home Maintenance", subcategories: ["Plumbing", "Solar"] },
        {
          name: "Tech/Recurring",
          subcategories: ["Cloud Storage", "AI Tools"],
        },
        {
          name: "Subscriptions",
          subcategories: ["Streaming", "Cloud Storage"],
        },
        { name: "Health", subcategories: ["Doctor", "Pharmacy"] },
        { name: "Personal Care", subcategories: ["Grooming", "Barber"] },
        { name: "Childcare", subcategories: ["School Fees"] },
        { name: "Pet Care", subcategories: ["Vet", "Dog Walker"] },
        { name: "Taxes", subcategories: ["Income Tax", "Penalties"] },
        { name: "Fees & Charges", subcategories: ["Bank Fees", "Penalties"] },
        { name: "Gifts/Donations", subcategories: ["Charity"] },
        { name: "Business Expenses", subcategories: ["Contractors"] },
      ],
      categoryBudgets: {
        Health: 200,
        "Personal Care": 100,
        "Home Maintenance": 400,
      },
    } as never);

    const names = settings.categories.map((c) => c.name);
    expect(names).not.toContain("Home Maintenance");
    expect(names).not.toContain("Tech/Recurring");
    expect(names).not.toContain("Personal Care");
    expect(names).not.toContain("Health");
    expect(names).not.toContain("Childcare");
    expect(names).not.toContain("Pet Care");
    expect(names).not.toContain("Taxes");
    expect(names).not.toContain("Fees & Charges");
    expect(names).not.toContain("Gifts/Donations");
    expect(names).not.toContain("Business Expenses");

    const housing = settings.categories.find((c) => c.name === "Housing");
    expect(housing?.subcategories).toContain("Solar");
    expect(housing?.subcategories).toContain("Repairs & Maintenance");
    expect(housing?.subcategories).not.toContain("Repairs");
    expect(housing?.subcategories).not.toContain("Property Tax");

    const subs = settings.categories.find((c) => c.name === "Subscriptions");
    expect(subs?.subcategories).toContain("AI Tools");
    expect(subs?.subcategories).toContain("Cloud & Hosting");
    expect(subs?.subcategories).not.toContain("Cloud Storage");

    const health = settings.categories.find((c) => c.name === "Health & Care");
    expect(health?.subcategories).toContain("Barber");
    expect(health?.subcategories).toContain("Doctor & Labs");

    const family = settings.categories.find((c) => c.name === "Family & Pets");
    expect(family?.subcategories).toContain("Dog Walker");

    expect(settings.categoryBudgets).toEqual({
      "Health & Care": 300,
      Housing: 400,
    });
    expect(settings.defaultsMergedRev).toBe(CATEGORY_SEED_REV);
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
    const once = mergeCategorySeeds([
      { name: "Food", subcategories: [] },
      { name: "Tech/Recurring", subcategories: ["Cloud Storage", "AI Tools"] },
    ]);
    const twice = mergeCategorySeeds(once);
    expect(twice).toEqual(once);
  });
});

describe("canonical expense category & subcategory resolution", () => {
  it("maps legacy consolidated categories and normalizes casing", () => {
    expect(canonicalExpenseCategory("Health")).toBe("Health & Care");
    expect(canonicalExpenseCategory("Personal Care")).toBe("Health & Care");
    expect(canonicalExpenseCategory("Home Maintenance")).toBe("Housing");
    expect(canonicalExpenseCategory("Tech/Recurring")).toBe("Subscriptions");
    expect(canonicalExpenseCategory("Childcare")).toBe("Family & Pets");
    expect(canonicalExpenseCategory("Pet Care")).toBe("Family & Pets");
    expect(canonicalExpenseCategory("Taxes")).toBe("Taxes & Fees");
    expect(canonicalExpenseCategory("Fees & Charges")).toBe("Taxes & Fees");
    expect(canonicalExpenseCategory("Gifts/Donations")).toBe(
      "Gifts & Donations",
    );
    expect(canonicalExpenseCategory("Business Expenses")).toBe("Business");
    expect(canonicalExpenseCategory("food")).toBe("Food");
  });

  it("maps unambiguous legacy subcategories across categories", () => {
    expect(canonicalExpenseSubcategory("Food", "Coffee & Tea")).toBe("Drinks");
    expect(canonicalExpenseSubcategory("Food", "Bakery")).toBe("Snacks");
    expect(canonicalExpenseSubcategory("Food", "snacks")).toBe("Snacks");
    expect(canonicalExpenseSubcategory("Transportation", "Parking")).toBe(
      "Parking & Tolls",
    );
    expect(canonicalExpenseSubcategory("Transportation", "Tolls")).toBe(
      "Parking & Tolls",
    );
    expect(canonicalExpenseSubcategory("Utilities", "Water")).toBe(
      "Water & Gas",
    );
    expect(canonicalExpenseSubcategory("Utilities", "Mobile Bill")).toBe(
      "Mobile",
    );
    expect(canonicalExpenseSubcategory("Health", "Doctor")).toBe(
      "Doctor & Labs",
    );
    expect(canonicalExpenseSubcategory("Personal Care", "Grooming")).toBe(
      "Grooming & Salon",
    );
    expect(canonicalExpenseSubcategory("Pet Care", "Grooming")).toBe(
      "Vet & Grooming",
    );
    expect(canonicalExpenseSubcategory("Tech/Recurring", "Cloud Storage")).toBe(
      "Cloud & Hosting",
    );
    expect(canonicalExpenseSubcategory("Taxes", "VAT/GST")).toBe("GST / VAT");
    expect(canonicalExpenseSubcategory("Fees & Charges", "ATM Charges")).toBe(
      "Bank & Service Fees",
    );
  });

  it("respects an explicitly configured custom category over legacy maps", () => {
    const custom = [{ name: "Health", subcategories: ["Checkup"] }];
    expect(canonicalExpenseCategory("health", custom)).toBe("Health");
    expect(canonicalExpenseSubcategory("Health", "checkup", custom)).toBe(
      "Checkup",
    );
  });
});
