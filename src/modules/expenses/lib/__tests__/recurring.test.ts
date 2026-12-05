import { describe, expect, it } from "vitest";
import {
  addCycle,
  computeDuePeriods,
  periodKey,
  isValidTemplate,
  type RecurringTemplate,
} from "../recurring";

function template(partial: Partial<RecurringTemplate> = {}): RecurringTemplate {
  return {
    name: "Netflix",
    cost: 15,
    currency: "USD",
    billing_cycle: "monthly",
    next_renewal_date: "2026-11-01T00:00:00.000Z",
    category: "Subscriptions",
    ...partial,
  };
}

describe("periodKey", () => {
  it("combines cycle and posting date", () => {
    expect(periodKey("monthly", "2026-11-01T00:00:00.000Z")).toBe(
      "monthly:2026-11-01",
    );
  });
});

describe("addCycle", () => {
  it("advances across month, quarter and year boundaries", () => {
    expect(addCycle(new Date(2026, 0, 31), "monthly").getDate()).toBe(28); // Feb 2026
    expect(addCycle(new Date(2026, 0, 1), "quarterly").getMonth()).toBe(3);
    expect(addCycle(new Date(2026, 0, 1), "yearly").getFullYear()).toBe(2027);
    expect(addCycle(new Date(2026, 0, 1), "weekly").getDate()).toBe(8);
    expect(addCycle(new Date(2026, 0, 1), "daily").getDate()).toBe(2);
  });
});

describe("computeDuePeriods", () => {
  const today = new Date("2026-12-05T12:00:00Z"); // Dec 5 2026

  it("returns nothing when the renewal is in the future", () => {
    const result = computeDuePeriods(
      template({ next_renewal_date: "2027-01-01T00:00:00.000Z" }),
      today,
    );
    expect(result.post).toEqual([]);
    expect(result.skipped).toBe(0);
  });

  it("posts all missed periods when under the cap", () => {
    const result = computeDuePeriods(
      template({ next_renewal_date: "2026-10-01T00:00:00.000Z" }),
      today,
    );
    expect(result.post).toEqual([
      "2026-10-01T00:00:00.000Z",
      "2026-11-01T00:00:00.000Z",
      "2026-12-01T00:00:00.000Z",
    ]);
    expect(result.skipped).toBe(0);
    expect(result.lastPostedDate).toBe("2026-12-01T00:00:00.000Z");
  });

  it("caps catch-up and reports skipped periods", () => {
    const result = computeDuePeriods(
      template({ next_renewal_date: "2026-05-01T00:00:00.000Z" }),
      today,
    );
    // May..Dec = 8 periods; posts Nov, Dec (most recent 3 incl Oct) — actually
    // the LAST 3: Oct, Nov, Dec. May–Sep (5) are skipped.
    expect(result.post).toEqual([
      "2026-10-01T00:00:00.000Z",
      "2026-11-01T00:00:00.000Z",
      "2026-12-01T00:00:00.000Z",
    ]);
    expect(result.skipped).toBe(5);
  });

  it("is idempotent after recording the last posted date", () => {
    const t = template({
      next_renewal_date: "2026-10-01T00:00:00.000Z",
      last_auto_post: {
        period_key: "monthly:2026-12-01",
        posted_at: "2026-12-01T00:00:00.000Z",
      },
    });
    const result = computeDuePeriods(t, today);
    expect(result.post).toEqual([]);
    expect(result.skipped).toBe(0);
  });

  it("continues from the last posted date, not next_renewal_date", () => {
    const t = template({
      next_renewal_date: "2026-09-01T00:00:00.000Z",
      last_auto_post: {
        period_key: "monthly:2026-10-01",
        posted_at: "2026-10-01T00:00:00.000Z",
      },
    });
    const result = computeDuePeriods(t, today);
    expect(result.post).toEqual([
      "2026-11-01T00:00:00.000Z",
      "2026-12-01T00:00:00.000Z",
    ]);
  });

  it("handles daily cycles with the cap", () => {
    const result = computeDuePeriods(
      template({
        billing_cycle: "daily",
        next_renewal_date: "2026-11-28T00:00:00.000Z",
      }),
      new Date("2026-12-02T12:00:00Z"),
    );
    expect(result.post).toHaveLength(3);
    expect(result.skipped).toBe(2); // Nov 28–29
    expect(result.post[2]).toBe("2026-12-02T00:00:00.000Z");
  });

  it("returns to the original month-end billing day after February", () => {
    const result = computeDuePeriods(
      template({ next_renewal_date: "2026-01-31T00:00:00.000Z" }),
      new Date("2026-03-31T12:00:00Z"),
    );
    expect(result.post.map((date) => date.slice(0, 10))).toEqual([
      "2026-01-31",
      "2026-02-28",
      "2026-03-31",
    ]);
    expect(result.nextRenewal).toBe("2026-04-30T00:00:00.000Z");
  });

  it("posts only the latest dates even after years of missed daily charges", () => {
    const result = computeDuePeriods(
      template({
        billing_cycle: "daily",
        next_renewal_date: "2020-01-01T00:00:00.000Z",
      }),
      new Date("2026-03-31T12:00:00Z"),
    );
    expect(result.post.map((date) => date.slice(0, 10))).toEqual([
      "2026-03-29",
      "2026-03-30",
      "2026-03-31",
    ]);
    expect(result.nextRenewal).toBe("2026-04-01T00:00:00.000Z");
  });

  it("advances nextRenewal beyond the last posted period", () => {
    const result = computeDuePeriods(
      template({ next_renewal_date: "2026-11-01T00:00:00.000Z" }),
      today,
    );
    expect(result.nextRenewal).toBe("2027-01-01T00:00:00.000Z");
  });
});

describe("isValidTemplate", () => {
  it("rejects malformed templates", () => {
    expect(isValidTemplate(template())).toBe(true);
    expect(isValidTemplate(template({ cost: -1 }))).toBe(false);
    expect(isValidTemplate(template({ next_renewal_date: "nope" }))).toBe(
      false,
    );
    expect(isValidTemplate({ ...template(), name: "" })).toBe(false);
  });
});
