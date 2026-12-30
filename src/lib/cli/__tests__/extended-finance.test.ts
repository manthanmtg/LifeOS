/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createCalculatorsAdapter } from "../adapters/calculators";
import {
  createEmiTrackerAdapter,
  EmiPaymentInputSchema,
  EmiPrepaymentInputSchema,
} from "../adapters/emi-tracker";
import {
  CliExpenseSpaceAnalyticsInputSchema,
  CliExpenseSpaceEntryCreateInputSchema,
  createExpenseSpaceEntriesAdapter,
  createExpenseSpacesAdapter,
} from "../adapters/expense-spaces";
import { createLendingAdapter } from "../adapters/lending";
import { createRecurringExpensesAdapter } from "../adapters/recurring-expenses";
import { MockCollection, mockDb } from "./mongo-mock";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
  default: vi.fn(),
}));

describe("extended CLI finance adapters", () => {
  let content: MockCollection;
  let system: MockCollection;
  let db: any;

  beforeEach(() => {
    vi.clearAllMocks();
    content = new MockCollection();
    system = new MockCollection();
    db = mockDb({ content, system }) as any;
  });

  it("manages recurring-expenses lifecycle: create, renew, undo, shift, duplicate, reorder", async () => {
    const adapter = createRecurringExpensesAdapter();
    const created = await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          name: "Cloud Host",
          cost: 20,
          currency: "USD",
          billing_cycle: "monthly",
          next_renewal_date: "2026-12-01",
          category: "Software",
        },
      },
    });
    expect(created.status).toBe(201);

    const renewed = await adapter.renew({
      db,
      id: created.data.id,
      query: new URLSearchParams(),
      body: { version: created.data.version },
    });
    expect((renewed.data.payload as any).next_renewal_date.slice(0, 7)).toBe(
      "2027-01",
    );

    const undone = await adapter["undo-renew"]({
      db,
      id: created.data.id,
      query: new URLSearchParams(),
      body: { version: renewed.data.version },
    });
    expect((undone.data.payload as any).next_renewal_date.slice(0, 10)).toBe(
      "2026-12-01",
    );

    const shifted = await adapter["shift-renewal"]({
      db,
      id: created.data.id,
      query: new URLSearchParams(),
      body: { version: undone.data.version, input: { steps: 3 } },
    });
    expect((shifted.data.payload as any).next_renewal_date.slice(0, 7)).toBe(
      "2027-03",
    );

    const copy = await adapter.duplicate({
      db,
      id: created.data.id,
      query: new URLSearchParams(),
      body: {},
    });
    expect((copy.data.payload as any).name).toBe("Cloud Host (Copy)");

    const reordered = await adapter.reorder({
      db,
      query: new URLSearchParams(),
      body: { input: { ids: [copy.data.id, created.data.id] } },
    });
    expect((reordered.data as any).updatedCount).toBe(2);

    const listed = await adapter.list({
      db,
      query: new URLSearchParams({ cycle: "monthly", search: "copy" }),
      body: null,
    });
    expect(listed.data).toHaveLength(1);
    expect((listed.data[0].payload as any).order).toBe(0);
  });

  it("manages expense-spaces, child entries, analytics, report PDF, and cascade delete", async () => {
    const spaces = createExpenseSpacesAdapter();
    const entries = createExpenseSpaceEntriesAdapter();

    const catId = "11111111-1111-4111-8111-111111111111";
    const subId = "22222222-2222-4222-8222-222222222222";
    const space = await spaces.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          name: "Japan Trip",
          currency: "INR",
          categories: [
            {
              id: catId,
              name: "Travel",
              is_active: true,
              subcategories: [{ id: subId, name: "Trains", is_active: true }],
            },
          ],
        },
      },
    });
    expect(space.status).toBe(201);

    await expect(
      spaces.create({
        db,
        query: new URLSearchParams(),
        body: { input: { name: "japan trip" } },
      }),
    ).rejects.toThrow(/already exists/i);

    const entry = await entries.create({
      db,
      parentId: space.data.id,
      query: new URLSearchParams(),
      body: {
        input: {
          amount: 4500,
          description: "Shinkansen ticket",
          paid_to: "JR East",
          category_id: catId,
          subcategory_id: subId,
          date: "2026-12-05",
          payment_method: "Credit Card",
        },
      },
    });
    expect(entry.status).toBe(201);
    expect((entry.data.payload as any).currency).toBe("INR");

    const analytics = await spaces.analytics({
      db,
      id: space.data.id,
      query: new URLSearchParams(),
      body: { input: {} },
    });
    expect((analytics.data as any).analytics.totals.amount).toBe(4500);

    const report = await spaces["report-download"]({
      db,
      id: space.data.id,
      query: new URLSearchParams(),
      body: {},
    });
    expect((report.data as any).content_type).toBe("application/pdf");
    expect((report.data as any).size).toBeGreaterThan(100);

    await expect(
      spaces.update({
        db,
        id: space.data.id,
        query: new URLSearchParams(),
        body: { version: space.data.version, input: { currency: "USD" } },
      }),
    ).rejects.toThrow();

    await expect(
      entries.list({
        db,
        query: new URLSearchParams({ from: "2026-02-31" }),
        body: null,
      }),
    ).rejects.toMatchObject({
      failure: { code: "INVALID_INPUT" },
    });

    await expect(
      entries.list({
        db,
        query: new URLSearchParams({ to: "2026-13-01" }),
        body: null,
      }),
    ).rejects.toMatchObject({
      failure: { code: "INVALID_INPUT" },
    });

    await spaces.delete({
      db,
      id: space.data.id,
      query: new URLSearchParams(),
      body: { version: space.data.version },
    });
    const remainingEntries = await entries.list({
      db,
      query: new URLSearchParams(),
      body: null,
    });
    expect(remainingEntries.data).toHaveLength(0);
  });

  it("validates expense-spaces CLI calendar dates, ranges, and ObjectIds", () => {
    expect(
      CliExpenseSpaceAnalyticsInputSchema.safeParse({
        date_from: "2026-01-01",
        date_to: "2026-01-31",
      }).success,
    ).toBe(true);

    expect(
      CliExpenseSpaceAnalyticsInputSchema.safeParse({
        date_from: "2026-02-30",
      }).success,
    ).toBe(false);

    expect(
      CliExpenseSpaceAnalyticsInputSchema.safeParse({
        date_from: "2026-05-10",
        date_to: "2026-05-01",
      }).success,
    ).toBe(false);

    expect(
      CliExpenseSpaceEntryCreateInputSchema.safeParse({
        amount: 100,
        description: "Coffee",
        paid_to: "Cafe",
        category_id: "11111111-1111-4111-8111-111111111111",
        date: "2026-02-15",
        space_id: ` ${new ObjectId().toHexString()} `,
      }).success,
    ).toBe(true);

    expect(
      CliExpenseSpaceEntryCreateInputSchema.safeParse({
        amount: 100,
        description: "Coffee",
        paid_to: "Cafe",
        category_id: "11111111-1111-4111-8111-111111111111",
        date: "2026-02-15",
        space_id: "not-an-object-id",
      }).success,
    ).toBe(false);
  });

  it("manages emi-tracker schedule, simulation, payments, floating rate changes, and CSV export", async () => {
    const adapter = createEmiTrackerAdapter();
    const loan = await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          title: "Home Loan",
          lender_name: "SBI",
          principal: 1000000,
          tenure_months: 120,
          interest_type: "floating",
          annual_interest_rate: 8.5,
          monthly_emi: 12399,
          start_date: "2026-01-01",
        },
      },
    });
    expect(loan.status).toBe(201);

    const sched = await adapter.schedule({
      db,
      id: loan.data.id,
      query: new URLSearchParams(),
      body: {},
    });
    expect((sched.data as any).rows.length).toBeGreaterThan(0);

    const sim = await adapter.simulate({
      db,
      id: loan.data.id,
      query: new URLSearchParams(),
      body: { input: { extra_monthly: 3000 } },
    });
    expect((sim.data as any).interestSaved).toBeGreaterThanOrEqual(0);

    const paid = await adapter["record-payment"]({
      db,
      id: loan.data.id,
      query: new URLSearchParams(),
      body: { version: loan.data.version, input: { date: "2026-02-05" } },
    });
    expect((paid.data.payload as any).payments).toHaveLength(1);

    const prepay = await adapter["record-prepayment"]({
      db,
      id: loan.data.id,
      query: new URLSearchParams(),
      body: { version: paid.data.version, input: { amount: 50000 } },
    });
    expect((prepay.data.payload as any).payments).toHaveLength(2);

    const rateAdjusted = await adapter["record-rate-change"]({
      db,
      id: loan.data.id,
      query: new URLSearchParams(),
      body: {
        version: prepay.data.version,
        input: { effective_date: "2026-06-01", annual_interest_rate: 8.1 },
      },
    });
    expect((rateAdjusted.data.payload as any).rate_adjustments).toHaveLength(1);

    const renamed = await adapter.update({
      db,
      id: loan.data.id,
      query: new URLSearchParams(),
      body: {
        version: rateAdjusted.data.version,
        input: { title: "Primary Home Loan" },
      },
    });
    const renamedPayload = renamed.data.payload as any;
    expect(renamedPayload.title).toBe("Primary Home Loan");
    expect(renamedPayload.interest_type).toBe("floating");
    expect(renamedPayload.payments).toHaveLength(2);
    expect(renamedPayload.rate_adjustments).toHaveLength(1);

    const customLoan = await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          title: "Car Loan",
          category: "Auto",
          currency: "USD",
          principal: 25000,
          tenure_months: 60,
          interest_type: "floating",
          annual_interest_rate: 6.2,
          monthly_emi: 486,
          processing_fee_financed: true,
          due_day_of_month: 15,
          recast_strategy: "keep_emi_adjust_tenure",
          start_date: "2026-01-15",
          status: "closed",
        },
      },
    });
    const updatedCustom = await adapter.update({
      db,
      id: customLoan.data.id,
      query: new URLSearchParams(),
      body: {
        version: customLoan.data.version,
        input: { lender_name: "Credit Union" },
      },
    });
    const customPayload = updatedCustom.data.payload as any;
    expect(customPayload.lender_name).toBe("Credit Union");
    expect(customPayload.category).toBe("Auto");
    expect(customPayload.currency).toBe("USD");
    expect(customPayload.interest_type).toBe("floating");
    expect(customPayload.processing_fee_financed).toBe(true);
    expect(customPayload.due_day_of_month).toBe(15);
    expect(customPayload.recast_strategy).toBe("keep_emi_adjust_tenure");
    expect(customPayload.status).toBe("closed");

    const csvRes = await adapter["export-schedule"]({
      db,
      id: loan.data.id,
      query: new URLSearchParams(),
      body: {},
    });
    expect((csvRes.data as any).csv).toContain("dueDate");
    expect((csvRes.data as any).csv).toContain("closing");

    for (const badUrl of [
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "ftp://example.com/receipt.pdf",
    ]) {
      expect(
        EmiPaymentInputSchema.safeParse({ receipt_url: badUrl }).success,
      ).toBe(false);
      expect(
        EmiPrepaymentInputSchema.safeParse({
          amount: 1000,
          receipt_url: badUrl,
        }).success,
      ).toBe(false);
    }
    expect(
      EmiPaymentInputSchema.safeParse({
        receipt_url: "https://example.com/receipt.pdf",
      }).success,
    ).toBe(true);
    expect(
      EmiPrepaymentInputSchema.safeParse({
        amount: 1000,
        receipt_url: "http://example.com/receipt.png",
      }).success,
    ).toBe(true);
  });

  it("manages lending loans tied to People contacts and repayments with balance checks", async () => {
    const borrowerId = new ObjectId();
    await content.insertOne({
      _id: borrowerId,
      module_type: "person",
      is_public: false,
      created_at: "2026-12-01T00:00:00.000Z",
      updated_at: "2026-12-01T00:00:00.000Z",
      payload: { name: "Arjun Rao", relationship: "friend", tags: [] },
    });

    const adapter = createLendingAdapter();
    const borrowersRes = await adapter.borrowers({
      db,
      query: new URLSearchParams(),
      body: {},
    });
    expect((borrowersRes.data as any[])[0].name).toBe("Arjun Rao");

    const created = await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          borrower_id: borrowerId.toHexString(),
          principal: 100000,
          lent_on: "2026-12-01",
          due_on: "2026-12-31",
        },
      },
    });
    expect(created.status).toBe(201);
    expect((created.data.payload as any).borrower_name).toBe("Arjun Rao");

    await expect(
      adapter.repay({
        db,
        id: created.data.id,
        query: new URLSearchParams(),
        body: {
          version: created.data.version,
          input: { amount: 200000, paid_on: "2026-12-05" },
        },
      }),
    ).rejects.toThrow(/exceeds/i);

    const repaid = await adapter.repay({
      db,
      id: created.data.id,
      query: new URLSearchParams(),
      body: {
        version: created.data.version,
        input: { amount: 100000, paid_on: "2026-12-05" },
      },
    });
    expect((repaid.data.payload as any).repayments).toHaveLength(1);

    const settled = await adapter.list({
      db,
      query: new URLSearchParams({ status: "settled" }),
      body: null,
    });
    expect(settled.data).toHaveLength(1);
  });

  it("discovers calculator definitions and executes typed calculate queries", async () => {
    const adapter = createCalculatorsAdapter();
    const listRes = await adapter.list({
      db,
      query: new URLSearchParams({ category: "core", search: "sip" }),
      body: null,
    });
    expect(listRes.data.some((c: any) => c.id === "sip")).toBe(true);

    const byCategoryName = await adapter.list({
      db,
      query: new URLSearchParams({ search: "investing & planning" }),
      body: null,
    });
    expect(byCategoryName.data.some((c: any) => c.id === "sip")).toBe(true);

    const detail = await adapter.get({
      db,
      id: "sip",
      query: new URLSearchParams(),
      body: null,
    });
    expect((detail.data as any).inputs.length).toBeGreaterThan(0);

    const calc = await adapter.calculate({
      db,
      id: "sip",
      query: new URLSearchParams(),
      body: {
        input: { monthlyInvestment: "5000", annualReturn: "8", years: "10" },
      },
    });
    expect(calc.data.categoryId).toBe("core");
    expect(calc.data.categoryName).toBe("Investing & Planning");
    expect(calc.data.inputsUsed).toEqual({
      monthlyInvestment: "5000",
      annualReturn: "8",
      years: "10",
    });
    expect((calc.data as any).result.primaryValue).toBeTruthy();

    await expect(
      adapter.get({ db, id: "nope", query: new URLSearchParams(), body: null }),
    ).rejects.toThrow(/Unknown calculator/i);
  });
});
