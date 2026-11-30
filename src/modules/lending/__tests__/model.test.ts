import { describe, expect, it } from "vitest";
import {
  formatAmount,
  LendingLoanSchema,
  outstanding,
  parseAmount,
} from "../model";

const loan = {
  borrower_id: "507f1f77bcf86cd799439011",
  borrower_name: "Asha",
  principal: 10001,
  lent_on: "2026-01-05",
  repayments: [
    {
      id: "915bdafe-df0e-47a3-b8b8-07b854c1f24a",
      amount: 4000,
      paid_on: "2026-02-05",
    },
  ],
};

describe("lending balances", () => {
  it("parses rupees into whole paise without rounding", () => {
    expect(parseAmount("100.01")).toBe(10001);
    expect(parseAmount("0.29")).toBe(29);
    expect(parseAmount("1.009")).toBeNull();
    expect(parseAmount("0")).toBeNull();
  });

  it("shows amounts with the full two paise digits", () => {
    expect(formatAmount(80010)).toBe("₹800.10");
  });

  it("subtracts repayments exactly", () => {
    expect(outstanding(loan)).toBe(6001);
    expect(outstanding({ ...loan, principal: 4000 })).toBe(0);
  });

  it("rejects overpayments, duplicate payments and dates before the loan", () => {
    expect(LendingLoanSchema.safeParse(loan).success).toBe(true);
    expect(
      LendingLoanSchema.safeParse({ ...loan, principal: 3999 }).success,
    ).toBe(false);
    expect(
      LendingLoanSchema.safeParse({
        ...loan,
        repayments: [...loan.repayments, ...loan.repayments],
      }).success,
    ).toBe(false);
    expect(
      LendingLoanSchema.safeParse({ ...loan, lent_on: "2026-03-05" }).success,
    ).toBe(false);
    expect(
      LendingLoanSchema.safeParse({ ...loan, due_on: "2026-01-04" }).success,
    ).toBe(false);
  });
});
