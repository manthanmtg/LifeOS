import { afterEach, describe, expect, it, vi } from "vitest";
import { PolicySchema, type Policy } from "./model";
import { insuranceRequestDay, policyWriteIssue } from "./write-validation";

function makePolicy(overrides: Partial<Policy> = {}): Policy {
  return PolicySchema.parse({
    name: "Family Health Cover",
    insurer: "Acme Insurance",
    category: "Health",
    currency: "INR",
    ...overrides,
  });
}

function makeRequest(headers?: HeadersInit): Request {
  return new Request("http://localhost/api/content", { headers });
}

describe("insuranceRequestDay", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("defaults to UTC when X-LifeOS-Timezone is missing", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-15T01:30:00Z"));
    expect(insuranceRequestDay(makeRequest())).toBe("2026-06-15");
  });

  it("falls back to UTC for empty or invalid timezone headers", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-15T01:30:00Z"));
    expect(insuranceRequestDay(makeRequest({ "X-LifeOS-Timezone": "" }))).toBe(
      "2026-06-15",
    );
    expect(
      insuranceRequestDay(makeRequest({ "X-LifeOS-Timezone": "Not/A_Zone" })),
    ).toBe("2026-06-15");
    expect(
      insuranceRequestDay(makeRequest({ "X-LifeOS-Timezone": "UTC+5:30" })),
    ).toBe("2026-06-15");
  });

  it("uses a valid IANA timezone behind UTC across midnight", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-15T01:30:00Z"));
    expect(
      insuranceRequestDay(
        makeRequest({ "X-LifeOS-Timezone": "America/Los_Angeles" }),
      ),
    ).toBe("2026-06-14");
  });

  it("uses a valid IANA timezone ahead of UTC across year boundary", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-31T20:00:00Z"));
    expect(
      insuranceRequestDay(makeRequest({ "X-LifeOS-Timezone": "Asia/Kolkata" })),
    ).toBe("2027-01-01");
  });
});

describe("policyWriteIssue", () => {
  const day = "2026-06-15";
  const payment = {
    due: "2026-06-10",
    paid: "2026-06-10",
    amount: 5000,
    reference: "PAY-1",
  };
  const claim = {
    title: "Clinic visit",
    reference: "CLM-1",
    date: "2026-06-12",
    amount: 1200,
    status: "Submitted" as const,
    received: 0,
    followUp: "",
    notes: "",
  };

  it("allows valid new policies with past and same-day entries", () => {
    const policy = makePolicy({
      payments: [{ ...payment, paid: day }],
      claims: [{ ...claim, date: day }],
    });
    expect(policyWriteIssue(policy, day)).toBeUndefined();
  });

  it("allows currency changes when previous policy has no ledger entries", () => {
    const previous = makePolicy({ currency: "INR", payments: [], claims: [] });
    const next = makePolicy({ currency: "USD" });
    expect(policyWriteIssue(next, day, previous)).toBeUndefined();
  });

  it("allows updates keeping the same currency when payments and claims exist", () => {
    const previous = makePolicy({
      currency: "INR",
      payments: [payment],
      claims: [claim],
    });
    const next = makePolicy({
      currency: "INR",
      payments: [payment],
      claims: [claim],
      notes: "Updated note",
    });
    expect(policyWriteIssue(next, day, previous)).toBeUndefined();
  });

  it("locks currency when previous policy has payments even if replacement omits them", () => {
    const previous = makePolicy({ currency: "INR", payments: [payment] });
    const next = makePolicy({ currency: "USD", payments: [] });
    expect(policyWriteIssue(next, day, previous)).toBe(
      "Currency is locked while payments or claims exist.",
    );
  });

  it("locks currency when previous policy has claims even if replacement omits them", () => {
    const previous = makePolicy({ currency: "INR", claims: [claim] });
    const next = makePolicy({ currency: "EUR", claims: [] });
    expect(policyWriteIssue(next, day, previous)).toBe(
      "Currency is locked while payments or claims exist.",
    );
  });

  it("rejects future payment dates even when due date is in the past", () => {
    const policy = makePolicy({
      payments: [
        payment,
        {
          ...payment,
          due: "2026-06-14",
          paid: "2026-06-16",
          reference: "PAY-2",
        },
      ],
    });
    expect(policyWriteIssue(policy, day)).toBe(
      "Payment and claim submission dates cannot be in the future.",
    );
  });

  it("rejects future claim submission dates across multiple claims", () => {
    const policy = makePolicy({
      claims: [claim, { ...claim, date: "2026-06-16", reference: "CLM-2" }],
    });
    expect(policyWriteIssue(policy, day)).toBe(
      "Payment and claim submission dates cannot be in the future.",
    );
  });

  it("reports the currency lock error before future date validation", () => {
    const previous = makePolicy({ currency: "INR", payments: [payment] });
    const next = makePolicy({
      currency: "USD",
      payments: [{ ...payment, paid: "2026-06-20" }],
    });
    expect(policyWriteIssue(next, day, previous)).toBe(
      "Currency is locked while payments or claims exist.",
    );
  });
});
