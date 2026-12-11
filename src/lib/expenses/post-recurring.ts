import { createHash, randomUUID } from "node:crypto";
import { MongoServerError, ObjectId, type Db } from "mongodb";
import {
  EXPENSE_SCHEDULE_TYPE,
  ExpensePostingBatchSchema,
  ExpenseSchema,
  ExpenseScheduleSchema,
} from "@/lib/schemas";
import {
  migrateScheduleCategory,
  scheduleCategories,
  type ScheduleDocument,
} from "./schedules";
import type { ContentDocument } from "@/lib/types";
import { computeDuePeriods } from "@/modules/expenses/lib/recurring";

export async function postRecurringExpenses(db: Db, now = new Date()) {
  const content = db.collection<ContentDocument>("content");
  const result = { created: 0, skipped: 0, failed: 0 };
  const schedules = db.collection<ScheduleDocument>("content");
  const categories = await scheduleCategories(db);
  const templates = schedules.find({
    module_type: EXPENSE_SCHEDULE_TYPE,
    "payload.active": true,
  });

  for await (const original of templates) {
    try {
      const doc = await migrateScheduleCategory(db, original, categories);
      if (!doc) continue;
      const template = ExpenseScheduleSchema.parse(doc.payload);
      let batch = doc.pending_post;
      if (!batch) {
        const due = computeDuePeriods(
          {
            ...template,
            cost: template.amount,
            name: template.description,
            next_renewal_date: `${template.next_date}T00:00:00.000Z`,
          },
          now,
        );
        if (!due.post.length) continue;

        // Reserve the batch before writing any ledger rows. Edits only succeed
        // when there is no pending batch. A retry can finish any reserved batch.
        batch = {
          id: randomUUID(),
          dates: due.post,
          next_date: due.nextRenewal.slice(0, 10),
          skipped: due.skipped,
        };
        const reserved = await schedules.updateOne(
          {
            _id: doc._id,
            updated_at: doc.updated_at,
            pending_post: { $exists: false },
          },
          { $set: { pending_post: batch } },
        );
        if (!reserved.modifiedCount) continue;
      }
      batch = ExpensePostingBatchSchema.parse(batch);

      for (const date of batch.dates) {
        const source = String(doc._id);
        const day = date.slice(0, 10);
        const digest = createHash("sha256")
          .update(`expense:${source}:${day}`)
          .digest("hex");
        const id = new ObjectId(digest.slice(0, 24));
        const payload = ExpenseSchema.parse({
          amount: template.amount,
          currency: template.currency,
          description: template.description,
          account: template.account,
          category: template.category,
          ...(template.merchant ? { merchant: template.merchant } : {}),
          ...(template.subcategory
            ? { subcategory: template.subcategory }
            : {}),
          tags: ["recurring"],
          date,
          type: "expense",
          is_recurring: true,
          recurring_source_id: source,
        });

        try {
          const write = await content.updateOne(
            { _id: id },
            {
              $setOnInsert: {
                module_type: "expense",
                is_public: false,
                created_at: now.toISOString(),
                updated_at: now.toISOString(),
                payload,
              },
            },
            { upsert: true },
          );
          result.created += write.upsertedCount;
        } catch (error) {
          // An upsert racing a peer may hit the unique _id constraint.
          if (!(error instanceof MongoServerError && error.code === 11000))
            throw error;
          if (
            !(await content.findOne({
              _id: id,
              "payload.recurring_source_id": source,
            }))
          ) {
            throw error;
          }
        }
      }

      const advanced = await schedules.updateOne(
        {
          _id: doc._id,
          "pending_post.id": batch.id,
        },
        {
          $set: {
            updated_at: new Date(
              Math.max(Date.now(), Date.parse(doc.updated_at) + 1),
            ).toISOString(),
            "payload.next_date": batch.next_date,
          },
          $unset: { pending_post: "" },
        },
      );
      if (advanced.modifiedCount) result.skipped += batch.skipped;
    } catch {
      result.failed += 1;
      console.error(
        "Recurring expense posting failed for template",
        String(original._id),
      );
    }
  }

  return result;
}
