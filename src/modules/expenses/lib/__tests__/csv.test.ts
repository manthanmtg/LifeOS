import { describe, expect, it } from "vitest";
import type { Expense, ExpenseSettings } from "../../components/types";
import { CSV_HEADERS, expensesToCsv, parseCsv, parseExpensesCsv } from "../csv";

const settings: ExpenseSettings = {
  categories: [
    { name: "Food", subcategories: [] },
    { name: "Other", subcategories: [] },
  ],
  defaultCurrency: "USD",
  defaultAccount: "UPI",
  monthlyBudget: 0,
  categoryBudgets: {},
  numberFormat: "western",
  theme: "calm",
  monthStartDay: 1,
  timezone: "",
  trackIncome: true,
  trackBudgets: true,
};

function expense(partial: Partial<Expense["payload"]> = {}): Expense {
  return {
    _id: "1",
    payload: {
      amount: 12.5,
      currency: "USD",
      description: "Coffee beans",
      category: "Food",
      date: "2026-11-20T10:00:00.000Z",
      type: "expense",
      is_recurring: false,
      ...partial,
    } as Expense["payload"],
    created_at: "2026-11-20T10:00:00.000Z",
  };
}

describe("expensesToCsv", () => {
  it("emits the extended header row and escaped cells", () => {
    const csv = expensesToCsv([
      expense({ description: 'Tea, "green"', tags: ["pantry", "drink"] }),
    ]);
    const [header, row] = csv.split("\n");
    expect(header).toBe(CSV_HEADERS.join(","));
    expect(row).toContain('"Tea, ""green"""');
    expect(row).toContain("pantry; drink");
  });
});

describe("parseCsv", () => {
  it("handles quotes, escaped quotes and CRLF", () => {
    const rows = parseCsv('a,"b, c","x ""y"""\r\nd,e,f\n');
    expect(rows).toEqual([
      ["a", "b, c", 'x "y"'],
      ["d", "e", "f"],
    ]);
  });
});

describe("parseExpensesCsv", () => {
  it("round-trips an export", () => {
    const csv = expensesToCsv([
      expense({
        merchant: "Roaster",
        subcategory: "Groceries",
        account: "Credit Card",
        type: "income",
        tags: ["a", "b"],
      }),
    ]);
    const result = parseExpensesCsv(csv, settings);
    expect(result.invalid).toEqual([]);
    expect(result.valid).toHaveLength(1);
    expect(result.valid[0]).toMatchObject({
      amount: 12.5,
      description: "Coffee beans",
      merchant: "Roaster",
      subcategory: "Groceries",
      account: "Credit Card",
      type: "income",
      tags: ["a", "b"],
      // CSV stores dates day-precision, so the round trip normalizes to midnight UTC.
      date: "2026-11-20T00:00:00.000Z",
    });
  });

  it("accepts legacy exports without the new columns", () => {
    const csv = [
      "Date,Type,Description,Merchant,Amount,Currency,Category,Account,Tags",
      "2026-11-20,expense,Snacks,,5.00,USD,Food,UPI,",
    ].join("\n");
    const result = parseExpensesCsv(csv, settings);
    expect(result.valid).toHaveLength(1);
    expect(result.valid[0].account).toBe("UPI");
  });

  it("flags invalid rows without dropping valid ones", () => {
    const csv = [
      "Date,Amount,Description",
      "2026-11-20,10,Valid entry",
      "bad-date,not-a-number,x",
      "2026-11-21,-3,Negative amount",
    ].join("\n");
    const result = parseExpensesCsv(csv, settings);
    expect(result.valid).toHaveLength(1);
    expect(result.invalid).toHaveLength(2);
    expect(result.invalid[0].rowNumber).toBe(3);
  });

  it("rejects CSVs without required columns", () => {
    const result = parseExpensesCsv("a,b,c\n1,2,3", settings);
    expect(result.valid).toEqual([]);
    expect(result.invalid[0].errors[0]).toMatch(/Date, Amount and Description/);
  });

  it("falls back to settings defaults for missing fields", () => {
    const csv = "Date,Amount,Description\n2026-11-20,9,Hoverboard";
    const result = parseExpensesCsv(csv, {
      ...settings,
      defaultCurrency: "INR",
      defaultAccount: "Cash",
    });
    expect(result.valid[0]).toMatchObject({
      currency: "INR",
      account: "Cash",
      type: "expense",
    });
  });
});
