// @vitest-environment node
import { ObjectId, type Db } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import type { z } from "zod";
import {
  EXPENSE_SCHEDULE_TYPE,
  ExpenseScheduleInputSchema,
} from "@/lib/schemas";
import { matches } from "@/lib/cli/__tests__/mongo-mock";
import { migrateScheduleCategory, type ScheduleDocument } from "../schedules";
import { DEFAULT_CATEGORIES } from "@/modules/expenses/components/types";
import { postRecurringExpenses } from "../post-recurring";

const input: z.input<typeof ExpenseScheduleInputSchema> = {
  description: "Internet",
  amount: 49,
  currency: "USD",
  account: "Credit Card",
  category: "Utilities",
  billing_cycle: "monthly",
  next_date: "2026-01-31",
  active: true,
};

function fixture(overrides: Partial<typeof input> = {}) {
  const doc: ScheduleDocument = {
    _id: new ObjectId(),
    module_type: EXPENSE_SCHEDULE_TYPE,
    updated_at: "2026-01-01T00:00:00.000Z",
    created_at: "2026-01-01T00:00:00.000Z",
    is_public: false,
    payload: {
      ...ExpenseScheduleInputSchema.parse({ ...input, ...overrides }),
      billing_day: 31,
    },
  };
  const posted = new Map<string, Record<string, unknown>>();
  const advance = vi.fn((nextDate: string) => {
    doc.payload.next_date = nextDate;
  });
  const updateOne = vi.fn(async (filter, update) => {
    if (update.$setOnInsert) {
      const id = String(filter._id);
      if (posted.has(id)) return { upsertedCount: 0 };
      posted.set(id, update.$setOnInsert);
      return { upsertedCount: 1 };
    }
    if (!matches(filter, doc)) return { modifiedCount: 0 };
    if (update.$set.pending_post) {
      if (doc.pending_post) return { modifiedCount: 0 };
      doc.pending_post = update.$set.pending_post;
      return { modifiedCount: 1 };
    }
    advance(update.$set["payload.next_date"]);
    doc.updated_at = update.$set.updated_at;
    delete doc.pending_post;
    return { modifiedCount: 1 };
  });
  const collection = {
    async *find(filter: Record<string, unknown>) {
      if (matches(filter, doc)) yield { ...doc, payload: { ...doc.payload } };
    },
    async findOne(filter: Record<string, unknown>) {
      return matches(filter, doc) ? doc : null;
    },
    async findOneAndUpdate(
      filter: Record<string, unknown>,
      update: { $set: Record<string, string> },
    ) {
      if (!matches(filter, doc)) return null;
      doc.payload.category = update.$set["payload.category"];
      if (update.$set["payload.subcategory"])
        doc.payload.subcategory = update.$set["payload.subcategory"];
      doc.updated_at = update.$set.updated_at;
      return { ...doc, payload: { ...doc.payload } };
    },
    updateOne,
  };
  return {
    db: { collection: () => collection } as unknown as Db,
    doc,
    posted,
    advance,
    updateOne,
  };
}

describe("native expense schedules", () => {
  it("preserves explicitly configured custom labels and reserved batches", async () => {
    const { db, doc } = fixture({
      category: "Tech/Recurring",
      subcategory: "Domains & Hosting",
    });
    const custom = [
      ...DEFAULT_CATEGORIES,
      { name: "Tech/Recurring", subcategories: ["Domains & Hosting"] },
    ];
    expect(await migrateScheduleCategory(db, doc, custom)).toBe(doc);
    doc.pending_post = {
      id: "pending",
      dates: [],
      next_date: "2026-02-28",
      skipped: 0,
    };
    expect(await migrateScheduleCategory(db, doc, DEFAULT_CATEGORIES)).toBe(
      doc,
    );
    expect(doc.payload.category).toBe("Tech/Recurring");
  });

  it("does not overwrite a concurrently edited schedule", async () => {
    const { db, doc } = fixture({
      category: "Tech/Recurring",
      subcategory: "Domains & Hosting",
    });
    const stale = { ...doc, payload: { ...doc.payload } };
    doc.updated_at = "2026-01-02T00:00:00.000Z";
    expect(
      await migrateScheduleCategory(db, stale, DEFAULT_CATEGORIES),
    ).toBeNull();
    expect(doc.payload.category).toBe("Tech/Recurring");
  });
  it("migrates legacy schedule categories before posting", async () => {
    const { db, doc, posted } = fixture({
      category: "Tech/Recurring",
      subcategory: "Domains & Hosting",
    });
    await postRecurringExpenses(db, new Date("2026-03-31T12:00:00Z"));
    expect(doc.payload.category).toBe("Subscriptions");
    expect(doc.payload.subcategory).toBe("Cloud & Hosting");
    expect([...posted.values()].length).toBeGreaterThan(0);
    for (const row of posted.values())
      expect(row.payload).toMatchObject({
        category: "Subscriptions",
        subcategory: "Cloud & Hosting",
      });
  });
  it("rejects impossible dates, invalid amounts, and client-supplied billing days", () => {
    expect(ExpenseScheduleInputSchema.safeParse(input).success).toBe(true);
    expect(
      ExpenseScheduleInputSchema.safeParse({
        ...input,
        next_date: "2026-02-30",
      }).success,
    ).toBe(false);
    expect(
      ExpenseScheduleInputSchema.safeParse({ ...input, amount: 0 }).success,
    ).toBe(false);
    expect(
      ExpenseScheduleInputSchema.safeParse({ ...input, billing_day: 31 })
        .success,
    ).toBe(false);
    // Subcategory is optional but must be non-empty when present.
    expect(
      ExpenseScheduleInputSchema.safeParse({
        ...input,
        subcategory: "Internet",
      }).success,
    ).toBe(true);
    expect(
      ExpenseScheduleInputSchema.safeParse({ ...input, subcategory: "" })
        .success,
    ).toBe(false);
    // Merchant is optional but must be non-empty when present.
    expect(
      ExpenseScheduleInputSchema.safeParse({ ...input, merchant: "Airtel" })
        .success,
    ).toBe(true);
    expect(
      ExpenseScheduleInputSchema.safeParse({ ...input, merchant: "" }).success,
    ).toBe(false);
  });

  it("carries the schedule's subcategory into posted ledger entries", async () => {
    const { db, posted } = fixture({ subcategory: "Internet" });
    await postRecurringExpenses(db, new Date("2026-03-31T12:00:00Z"));
    const payloads = [...posted.values()].map(
      ({ payload }) => payload,
    ) as Array<Record<string, unknown>>;
    expect(payloads.length).toBeGreaterThan(0);
    for (const payload of payloads) {
      expect(payload.subcategory).toBe("Internet");
    }
  });

  it("carries the schedule's merchant into posted ledger entries", async () => {
    const { db, posted } = fixture({ merchant: "Airtel" });
    await postRecurringExpenses(db, new Date("2026-03-31T12:00:00Z"));
    const payloads = [...posted.values()].map(
      ({ payload }) => payload,
    ) as Array<Record<string, unknown>>;
    expect(payloads.length).toBeGreaterThan(0);
    for (const payload of payloads) {
      expect(payload.merchant).toBe("Airtel");
    }
  });

  it("posts schedules without a merchant and keeps the key absent", async () => {
    const { db, posted } = fixture();
    await postRecurringExpenses(db, new Date("2026-03-31T12:00:00Z"));
    expect(posted.size).toBeGreaterThan(0);
    for (const row of posted.values()) {
      expect("merchant" in (row.payload as Record<string, unknown>)).toBe(
        false,
      );
    }
  });

  it("posts each month-end once across simultaneous browser and CLI runs", async () => {
    const { db, doc, posted, advance } = fixture();
    const now = new Date("2026-03-31T12:00:00Z");
    const results = await Promise.all([
      postRecurringExpenses(db, now),
      postRecurringExpenses(db, now),
    ]);
    expect(results.reduce((total, result) => total + result.created, 0)).toBe(
      3,
    );
    expect(results.every(({ failed }) => failed === 0)).toBe(true);
    expect(posted.size).toBe(3);
    expect(advance).toHaveBeenCalledTimes(1);
    expect(doc.payload.next_date).toBe("2026-04-30");
    expect([...posted.values()].map(({ payload }) => payload)).toContainEqual(
      expect.objectContaining({
        date: "2026-02-28T00:00:00.000Z",
        account: "Credit Card",
        recurring_source_id: String(doc._id),
      }),
    );
  });

  it("retries after a partial write and leaves other module templates alone", async () => {
    const { db, doc, posted, updateOne } = fixture();
    const now = new Date("2026-02-28T12:00:00Z");
    const write = updateOne.getMockImplementation()!;
    updateOne
      .mockImplementationOnce(write)
      .mockImplementationOnce(write)
      .mockRejectedValueOnce(new Error("interrupted"));
    expect(await postRecurringExpenses(db, now)).toEqual({
      created: 1,
      failed: 1,
      skipped: 0,
    });
    expect(doc.payload.next_date).toBe("2026-01-31");
    expect(doc.pending_post?.dates).toHaveLength(2);
    expect(await postRecurringExpenses(db, now)).toEqual({
      created: 1,
      failed: 0,
      skipped: 0,
    });
    expect(posted.size).toBe(2);
    doc.module_type = "recurring_expense";
    expect(
      await postRecurringExpenses(db, new Date("2026-04-30T12:00:00Z")),
    ).toEqual({ created: 0, failed: 0, skipped: 0 });
  });
});
