import { ObjectId, type Db } from "mongodb";
import type { z } from "zod";
import {
  EXPENSE_SCHEDULE_TYPE,
  ExpensePostingBatchSchema,
  ExpenseScheduleInputSchema,
  ExpenseScheduleSchema,
} from "@/lib/schemas";
import type { ContentDocument } from "@/lib/types";

export type ScheduleInput = z.output<typeof ExpenseScheduleInputSchema>;
export type SchedulePayload = z.output<typeof ExpenseScheduleSchema>;
export type ScheduleDocument = ContentDocument<SchedulePayload> & {
  pending_post?: z.output<typeof ExpensePostingBatchSchema>;
};

function scheduleRecord(doc: ScheduleDocument) {
  const { billing_day, ...input } = doc.payload;
  return {
    id: String(doc._id),
    version: doc.updated_at,
    ...input,
    billing_day,
    posting_pending: !!doc.pending_post,
  };
}

export async function listExpenseSchedules(db: Db) {
  const docs = await db
    .collection<ScheduleDocument>("content")
    .find({ module_type: EXPENSE_SCHEDULE_TYPE })
    .sort({ "payload.next_date": 1, _id: 1 })
    .toArray();
  return docs.map(scheduleRecord);
}

export type ExpenseScheduleRecord = ReturnType<typeof scheduleRecord>;

export async function createExpenseSchedule(db: Db, input: ScheduleInput) {
  const now = new Date().toISOString();
  const doc = {
    module_type: EXPENSE_SCHEDULE_TYPE,
    payload: { ...input, billing_day: Number(input.next_date.slice(8, 10)) },
    is_public: false,
    created_at: now,
    updated_at: now,
  };
  const result = await db
    .collection<ScheduleDocument>("content")
    .insertOne(doc);
  return scheduleRecord({ ...doc, _id: result.insertedId });
}

export async function deleteExpenseSchedule(
  db: Db,
  id: string,
  version: string,
) {
  if (!ObjectId.isValid(id)) return null;
  const deleted = await db
    .collection<ScheduleDocument>("content")
    .findOneAndDelete({
      _id: new ObjectId(id),
      module_type: EXPENSE_SCHEDULE_TYPE,
      updated_at: version,
      pending_post: { $exists: false },
    });
  return deleted ? scheduleRecord(deleted) : null;
}

export async function updateExpenseSchedule(
  db: Db,
  id: string,
  version: string,
  input: ScheduleInput,
) {
  if (!ObjectId.isValid(id)) return null;
  const content = db.collection<ScheduleDocument>("content");
  const filter = {
    _id: new ObjectId(id),
    module_type: EXPENSE_SCHEDULE_TYPE,
    updated_at: version,
    pending_post: { $exists: false },
  };
  const current = await content.findOne(filter);
  if (!current) return null;
  const sameDate =
    current.payload.next_date === input.next_date &&
    current.payload.billing_cycle === input.billing_cycle;
  const payload = {
    ...input,
    billing_day: sameDate
      ? current.payload.billing_day
      : Number(input.next_date.slice(8, 10)),
  };
  const updatedAt = new Date(
    Math.max(Date.now(), Date.parse(version) + 1),
  ).toISOString();
  const updated = await content.findOneAndUpdate(
    filter,
    {
      $set: { payload, updated_at: updatedAt },
    },
    { returnDocument: "after" },
  );
  return updated ? scheduleRecord(updated) : null;
}
