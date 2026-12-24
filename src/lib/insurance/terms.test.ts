import { describe, expect, it } from "vitest";
import { anniversary, hasTerm, nextPayout, termDates } from "./terms";

const policy = {
  termType: "Maturity" as const,
  start: "2024-02-29",
  frequency: "Quarterly" as const,
  payingYears: 2,
  waitingYears: 1,
  priorPayments: 1,
  payoutEvery: 1,
};

describe("insurance terms", () => {
  it("recognizes only maturity and income terms", () => {
    expect(hasTerm({ termType: "Manual" })).toBe(false);
    expect(hasTerm({ termType: "Maturity" })).toBe(true);
    expect(hasTerm({ termType: "Income" })).toBe(true);
  });

  it("clamps anniversaries without losing the original billing day", () => {
    expect(anniversary("2024-01-31", 1)).toBe("2024-02-29");
    expect(anniversary("2024-01-31", 2)).toBe("2024-03-31");
    expect(anniversary("2024-02-29", 48)).toBe("2028-02-29");
  });

  it("calculates payment and maturity dates from the original start", () => {
    expect(termDates(policy)).toEqual({
      totalPayments: 8,
      years: 3,
      lastPremium: "2025-11-29",
      waitingStarts: "2026-02-28",
      target: "2027-02-28",
      firstDue: "2024-05-29",
    });
  });

  it("clears the next premium when all payments are accounted for", () => {
    expect(termDates({ ...policy, priorPayments: 8 })?.firstDue).toBe("");
  });

  it("rejects manual, empty, and invalid terms", () => {
    expect(termDates({ ...policy, termType: "Manual" })).toBeNull();
    expect(termDates({ ...policy, start: "" })).toBeNull();
    expect(termDates({ ...policy, payingYears: -1 })).toBeNull();
    expect(termDates({ ...policy, waitingYears: 119 })).toBeNull();
    expect(termDates({ ...policy, frequency: "One-time" })).toBeNull();
  });

  it("finds the next maturity payout and excludes the maturity date", () => {
    const p = { ...policy, expiry: "" };
    expect(nextPayout(p, "2025-02-28")).toBe("2025-02-28");
    expect(nextPayout(p, "2025-03-01")).toBe("2026-02-28");
    expect(nextPayout(p, "2026-03-01")).toBe("");
  });

  it("starts income payouts at maturity and respects expiry", () => {
    const p = { ...policy, termType: "Income" as const, expiry: "2028-02-29" };
    expect(nextPayout(p, "2026-01-01")).toBe("2027-02-28");
    expect(nextPayout(p, "2027-03-01")).toBe("2028-02-29");
    expect(nextPayout(p, "2028-03-01")).toBe("");
  });
});
