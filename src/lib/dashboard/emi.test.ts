import { describe, expect, it } from "vitest";
import { nextInstallment } from "@/lib/dashboard/emi";
import type { EmiLoan } from "@/modules/emi-tracker/types";

function makeLoan(overrides: Partial<EmiLoan["payload"]> = {}): EmiLoan {
  return {
    _id: "loan-1",
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    payload: {
      title: "Car Loan",
      category: "vehicle",
      currency: "INR",
      principal: 3000,
      tenure_months: 3,
      interest_type: "fixed",
      annual_interest_rate: 0,
      monthly_emi: 1000,
      processing_fee_financed: false,
      start_date: "2026-01-01",
      due_day_of_month: 5,
      first_due_date: "2026-02-05",
      recast_strategy: "keep_tenure_adjust_emi",
      rate_adjustments: [],
      payments: [],
      documents: [],
      status: "active",
      ...overrides,
    },
  };
}

describe("nextInstallment", () => {
  it("returns undefined for closed loans", () => {
    expect(
      nextInstallment(makeLoan({ status: "closed" }), "2026-01-01"),
    ).toBeUndefined();
  });

  it("returns undefined for archived loans", () => {
    expect(
      nextInstallment(makeLoan({ status: "archived" }), "2026-01-01"),
    ).toBeUndefined();
  });

  it("returns the first scheduled installment when today is before all due dates", () => {
    const row = nextInstallment(makeLoan(), "2026-01-15");
    expect(row?.index).toBe(1);
    expect(row?.due_date.slice(0, 10)).toBe("2026-02-05");
    expect(row?.emi).toBe(1000);
  });

  it("includes an installment due strictly on today", () => {
    const row = nextInstallment(makeLoan(), "2026-03-05");
    expect(row?.index).toBe(2);
    expect(row?.due_date.slice(0, 10)).toBe("2026-03-05");
  });

  it("skips past due dates without inferring arrears", () => {
    const row = nextInstallment(makeLoan(), "2026-03-06");
    expect(row?.index).toBe(3);
    expect(row?.due_date.slice(0, 10)).toBe("2026-04-05");
  });

  it("returns undefined when today is after the final due date", () => {
    expect(nextInstallment(makeLoan(), "2026-04-06")).toBeUndefined();
  });

  it("skips an installment covered by a matching emi payment with a full ISO timestamp", () => {
    const loan = makeLoan({
      payments: [
        {
          date: "2026-02-05T14:30:00.000Z",
          amount: 1000,
          kind: "emi",
        },
      ],
    });
    const row = nextInstallment(loan, "2026-02-01");
    expect(row?.index).toBe(2);
    expect(row?.due_date.slice(0, 10)).toBe("2026-03-05");
  });

  it("sums multiple partial emi payments on the same calendar date", () => {
    const loan = makeLoan({
      payments: [
        { date: "2026-02-05T09:00:00.000Z", amount: 400, kind: "emi" },
        { date: "2026-02-05T18:00:00.000Z", amount: 600, kind: "emi" },
      ],
    });
    const row = nextInstallment(loan, "2026-02-05");
    expect(row?.index).toBe(2);
    expect(row?.due_date.slice(0, 10)).toBe("2026-03-05");
  });

  it("keeps an installment when partial emi payments total less than the scheduled emi", () => {
    const loan = makeLoan({
      payments: [
        { date: "2026-02-05", amount: 400, kind: "emi" },
        { date: "2026-02-05", amount: 599.99, kind: "emi" },
      ],
    });
    const row = nextInstallment(loan, "2026-02-05");
    expect(row?.index).toBe(1);
    expect(row?.due_date.slice(0, 10)).toBe("2026-02-05");
  });

  it("ignores prepayment entries when checking whether a scheduled emi is paid", () => {
    const loan = makeLoan({
      payments: [{ date: "2026-02-05", amount: 1000, kind: "prepayment" }],
    });
    const row = nextInstallment(loan, "2026-02-05");
    expect(row?.index).toBe(1);
    expect(row?.due_date.slice(0, 10)).toBe("2026-02-05");
  });

  it("does not match an emi payment recorded on a different calendar date", () => {
    const loan = makeLoan({
      payments: [
        { date: "2026-02-04", amount: 1000, kind: "emi" },
        { date: "2026-02-06", amount: 1000, kind: "emi" },
      ],
    });
    const row = nextInstallment(loan, "2026-02-05");
    expect(row?.index).toBe(1);
    expect(row?.due_date.slice(0, 10)).toBe("2026-02-05");
  });

  it("returns undefined when all installments on or after today are paid", () => {
    const loan = makeLoan({
      payments: [{ date: "2026-04-05", amount: 1000, kind: "emi" }],
    });
    expect(nextInstallment(loan, "2026-04-01")).toBeUndefined();
  });

  it("respects the decimals argument when computing the schedule", () => {
    const loan = makeLoan({
      principal: 10000,
      tenure_months: 12,
      annual_interest_rate: 10,
      monthly_emi: 879.16,
    });
    const rounded = nextInstallment(loan, "2026-01-01", 0);
    const precise = nextInstallment(loan, "2026-01-01", 2);
    expect(rounded?.interest).toBe(Math.round(rounded!.interest));
    expect(Number.isInteger(precise?.interest)).toBe(false);
  });
});
