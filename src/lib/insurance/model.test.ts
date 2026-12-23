import { describe, expect, it } from "vitest";
import { PolicySchema, annualCost, milestones, nextDue, state } from "./model";

const basic = {
  name: "Household",
  insurer: "Example",
  category: "Health",
  premium: 1500,
  frequency: "Monthly",
  firstDue: "2028-01-31",
};
const paid = (due: string) => ({ due, paid: due, amount: 1500 });
describe("Insurance", () => {
  it("advances only matching payments, retaining the original billing day", () => {
    const p = PolicySchema.parse(basic);
    expect(annualCost(p, "2028-01-01")).toBe(18000);
    expect(nextDue(p)).toBe("2028-01-31");
    p.payments.push({ ...paid("2028-01-31"), reference: "" });
    expect(nextDue(p)).toBe("2028-02-29");
    p.payments.push({ ...paid("2028-02-29"), reference: "" });
    expect(nextDue(p)).toBe("2028-03-31");
    expect(nextDue({ ...p, payUntil: "2028-02-29" })).toBe("");
    expect(nextDue({ ...p, frequency: "One-time" })).toBe("");
    expect(nextDue({ ...p, payments: p.payments.slice(1) })).toBe("2028-01-31");
  });
  it("tracks overdue premiums, open follow-ups and separate maturity dates", () => {
    const claim = {
      date: "2028-01-20",
      title: "Replacement",
      amount: 700,
      status: "Submitted",
      followUp: "2028-02-03",
    };
    const p = PolicySchema.parse({
      ...basic,
      expiry: "2028-02-15",
      maturity: "2028-05-01",
      claims: [claim, { ...claim, status: "Settled" }],
    });
    expect(milestones(p, "2028-02-02").map((e) => e.kind)).toEqual([
      "Premium",
      "Follow-up",
      "Expiry",
      "Maturity",
    ]);
    expect(state(p, "2028-02-15")).toBe("Active");
    expect(state(p, "2028-02-16")).toBe("Expired");
    expect(state(p, "2028-05-01")).toBe("Matured");
    expect(milestones({ ...p, archived: true }, "2028-02-01")).toEqual([]);
  });
  it.each([
    { nominees: [{ name: "A", share: 90 }] },
    { payments: [paid("2028-01-31"), paid("2028-01-31")] },
    { maturity: "2027-02-29" },
    { start: "2028-02-02", expiry: "2028-01-01" },
    { premium: 0 },
    { document: "javascript:alert(1)" },
  ])("rejects inconsistent or unsafe input %o", (input) => {
    expect(PolicySchema.safeParse({ ...basic, ...input }).success).toBe(false);
  });
});
