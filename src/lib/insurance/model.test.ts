import { describe, expect, it } from "vitest";
import {
  PolicySchema,
  annualCost,
  milestones,
  nextDue,
  state,
  timeline,
  ScheduleSchema,
} from "./model";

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

describe("Life policy terms", () => {
  const base = {
    name: "Life",
    insurer: "LIC",
    category: "Life",
    premium: 30000,
    termType: "Maturity",
    payingYears: 10,
    waitingYears: 6,
    start: "2015-01-31",
  };
  it("keeps the final premium, waiting boundary and maturity separate", () => {
    const p = PolicySchema.parse({ ...base, priorPayments: 10 });
    expect(p).toMatchObject({
      maturity: "2031-01-31",
      payUntil: "2024-01-31",
      firstDue: "",
    });
    expect(nextDue(p)).toBe("");
    expect(annualCost(p, "2024-01-31")).toBe(0);
    expect(timeline(p, "2025-01-30")?.phase).toBe("Paying");
    expect(timeline(p, "2025-01-31")).toMatchObject({
      phase: "Waiting",
      remainingPayments: 0,
      estimatedRemaining: 0,
    });
    expect(state(p, "2031-01-30")).toBe("Active");
    expect(timeline(p, "2031-01-31")?.phase).toBe("Matured");
    expect(milestones(ScheduleSchema.parse(p), "2025-01-31")).toEqual([
      { date: "2025-01-31", kind: "Waiting" },
      { date: "2031-01-31", kind: "Maturity" },
    ]);
  });
  it("honours completed instalments and reanchors after a short month", () => {
    const p = PolicySchema.parse({
      ...base,
      frequency: "Monthly",
      priorPayments: 1,
      payments: [paid("2015-02-28")],
    });
    expect(nextDue(p)).toBe("2015-03-31");
    expect(p.payUntil).toBe("2024-12-31");
    expect(timeline(p, "2015-03-01")).toMatchObject({
      totalPayments: 120,
      remainingPayments: 118,
      estimatedRemaining: 3540000,
    });
    expect(
      nextDue(
        PolicySchema.parse({
          ...base,
          priorPayments: 9,
          payments: [paid("2024-01-31")],
        }),
      ),
    ).toBe("");
    expect(annualCost(PolicySchema.parse(base), "2026-01-01")).toBe(0);
    expect(nextDue(PolicySchema.parse(base))).toBe(base.start);
  });
  it("uses annual income anniversaries without a false maturity date", () => {
    const p = PolicySchema.parse({
      ...base,
      start: "2020-02-29",
      termType: "Income",
      payingYears: 5,
      priorPayments: 5,
      payoutAmount: 20000,
    });
    expect(p.maturity).toBe("");
    expect(timeline(p, "2031-02-28")).toMatchObject({
      phase: "Income",
      target: "2031-02-28",
      nextPayout: "2031-02-28",
    });
    expect(milestones(p, "2031-03-01")).toEqual([
      { date: "2032-02-29", kind: "Income" },
    ]);
    expect(milestones({ ...p, archived: true }, "2031-03-01")).toEqual([]);
  });
  it("ends periodic money back before maturity and supports single and regular premiums", () => {
    const p = PolicySchema.parse({
      ...base,
      payingYears: 15,
      waitingYears: 5,
      payoutEvery: 5,
    });
    expect(timeline(p, "2025-02-01")?.nextPayout).toBe("2030-01-31");
    expect(timeline(p, "2030-02-01")?.nextPayout).toBe("");
    expect(
      timeline(PolicySchema.parse({ ...base, waitingYears: 0 }), "2025-01-31")
        ?.phase,
    ).toBe("Matured");
    const single = PolicySchema.parse({
      ...base,
      frequency: "One-time",
      payingYears: 0,
    });
    expect(timeline(single, "2016-01-01")).toMatchObject({
      totalPayments: 1,
      phase: "Waiting",
      target: "2021-01-31",
    });
  });
  it.each([
    { category: "Health" },
    { start: "" },
    { premium: 0 },
    { payingYears: 0 },
    { waitingYears: -1 },
    { waitingYears: 0.5 },
    { payoutEvery: 16 },
    { frequency: "One-time" },
    { priorPayments: 11 },
    { priorPayments: 1, payments: [paid(base.start)] },
    { payments: [paid("2025-01-31")] },
    { expiry: "2020-12-31" },
  ])("rejects invalid term combinations %o", (patch) => {
    expect(PolicySchema.safeParse({ ...base, ...patch }).success).toBe(false);
  });
});
