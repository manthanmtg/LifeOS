import { ObjectId, type Db } from "mongodb";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createExpenseSchedule,
  deleteExpenseSchedule,
  updateExpenseSchedule,
  type ScheduleInput,
} from "../schedules";

const id = new ObjectId("64b000000000000000000001");
const version = "2026-01-01T00:00:00.000Z";
const input: ScheduleInput = {
  description: "Rent",
  amount: 100,
  currency: "USD",
  account: "UPI",
  category: "Housing",
  billing_cycle: "monthly",
  next_date: "2026-02-28",
  active: true,
};

function database() {
  const content = {
    insertOne: vi.fn().mockResolvedValue({ insertedId: id }),
    findOne: vi.fn(),
    findOneAndUpdate: vi.fn(),
    findOneAndDelete: vi.fn(),
  };
  return { content, db: { collection: vi.fn(() => content) } as unknown as Db };
}

afterEach(() => vi.useRealTimers());

describe("expense schedules", () => {
  it("creates a private schedule with a billing day derived from its date", async () => {
    vi.useFakeTimers().setSystemTime(new Date(version));
    const { db, content } = database();
    const result = await createExpenseSchedule(db, input);
    expect(content.insertOne).toHaveBeenCalledWith({
      module_type: "expense_schedule",
      payload: { ...input, billing_day: 28 },
      is_public: false,
      created_at: version,
      updated_at: version,
    });
    expect(result).toMatchObject({
      id: String(id),
      version,
      billing_day: 28,
      posting_pending: false,
    });
  });

  it("rejects invalid identifiers without querying the database", async () => {
    const { db } = database();
    expect(
      await updateExpenseSchedule(db, "invalid", version, input),
    ).toBeNull();
    expect(await deleteExpenseSchedule(db, "invalid", version)).toBeNull();
    expect(db.collection).not.toHaveBeenCalled();
  });

  it("does not update a missing, stale, or reserved schedule", async () => {
    const { db, content } = database();
    content.findOne.mockResolvedValue(null);
    expect(
      await updateExpenseSchedule(db, String(id), version, input),
    ).toBeNull();
    expect(content.findOne).toHaveBeenCalledWith({
      _id: id,
      module_type: "expense_schedule",
      updated_at: version,
      pending_post: { $exists: false },
    });
    expect(content.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it("preserves the original billing day when date and cycle are unchanged", async () => {
    vi.useFakeTimers().setSystemTime(new Date(version));
    const { db, content } = database();
    content.findOne.mockResolvedValue({
      payload: { ...input, billing_day: 31 },
    });
    content.findOneAndUpdate.mockResolvedValue({
      _id: id,
      payload: { ...input, billing_day: 31 },
      updated_at: "2026-01-01T00:00:00.001Z",
    });
    const result = await updateExpenseSchedule(db, String(id), version, input);
    expect(result).toMatchObject({
      billing_day: 31,
      version: "2026-01-01T00:00:00.001Z",
    });
    expect(
      content.findOneAndUpdate.mock.calls[0][1].$set.payload.billing_day,
    ).toBe(31);
  });

  it("recalculates the billing day when the cycle changes and handles a concurrent update", async () => {
    const { db, content } = database();
    content.findOne.mockResolvedValue({
      payload: { ...input, billing_cycle: "yearly", billing_day: 31 },
    });
    content.findOneAndUpdate.mockResolvedValue(null);
    expect(
      await updateExpenseSchedule(db, String(id), version, input),
    ).toBeNull();
    expect(
      content.findOneAndUpdate.mock.calls[0][1].$set.payload.billing_day,
    ).toBe(28);
  });

  it("deletes only the matching unreserved version and returns its record", async () => {
    const { db, content } = database();
    content.findOneAndDelete.mockResolvedValue({
      _id: id,
      payload: { ...input, billing_day: 28 },
      updated_at: version,
    });
    expect(await deleteExpenseSchedule(db, String(id), version)).toMatchObject({
      id: String(id),
      version,
      posting_pending: false,
    });
    expect(content.findOneAndDelete).toHaveBeenCalledWith({
      _id: id,
      module_type: "expense_schedule",
      updated_at: version,
      pending_post: { $exists: false },
    });
    content.findOneAndDelete.mockResolvedValue(null);
    expect(await deleteExpenseSchedule(db, String(id), version)).toBeNull();
  });
});
