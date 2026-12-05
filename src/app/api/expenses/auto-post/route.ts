import { getDb } from "@/lib/mongodb";
import { ContentDocument, SystemConfig } from "@/lib/types";
import { ExpenseSchema, RecurringExpenseSchema } from "@/lib/schemas";
import { ApiSuccess, ApiError } from "@/lib/api-response";
import {
  computeDuePeriods,
  isValidTemplate,
  periodKey,
  type RecurringTemplate,
} from "@/modules/expenses/lib/recurring";
import { normalizeExpenseSettings } from "@/modules/expenses/lib/settings-migration";

/**
 * Lazy recurring auto-post sweep.
 *
 * POST /api/expenses/auto-post
 *
 * Scans active recurring_expense templates with auto_post enabled, creates
 * one expense entry per due period (catch-up capped at 3 missed periods per
 * template), records period keys for idempotency, and advances the template's
 * next_renewal_date. Safe to call repeatedly; repeats are no-ops.
 */
export async function POST() {
  try {
    const db = await getDb();
    const contentColl = db.collection<ContentDocument>("content");
    const systemColl = db.collection<SystemConfig>("system");

    // Settings provide the fallback account for auto-posted entries.
    const systemDoc = await systemColl.findOne({ _id: "global" });
    const settings = normalizeExpenseSettings(
      (systemDoc?.expenseSettings ?? undefined) as never,
    );

    const templates = await contentColl
      .find({ module_type: "recurring_expense" })
      .toArray();

    // Guard against duplicates across concurrent sweeps or a crash between
    // insert and template update: index every already-posted (source, date)
    // pair once and skip matching inserts.
    const templateIds = templates.map((doc) => String(doc._id));
    const postedPairs = new Set<string>();
    if (templateIds.length > 0) {
      const posted = await contentColl
        .find({
          module_type: "expense",
          "payload.recurring_source_id": { $in: templateIds },
        })
        .project({ "payload.recurring_source_id": 1, "payload.date": 1 })
        .toArray();
      for (const entry of posted) {
        const source = entry.payload?.recurring_source_id;
        const date = entry.payload?.date;
        if (typeof source === "string" && typeof date === "string") {
          postedPairs.add(`${source}|${date.slice(0, 10)}`);
        }
      }
    }
    const alreadyPosted = (sourceId: string, dateISO: string) =>
      postedPairs.has(`${sourceId}|${dateISO.slice(0, 10)}`);

    const now = new Date();
    let created = 0;
    let skipped = 0;
    const templateReports: {
      name: string;
      created: number;
      skipped: number;
    }[] = [];

    for (const doc of templates) {
      try {
        const parsedTemplate = RecurringExpenseSchema.safeParse(doc.payload);
        if (!parsedTemplate.success) continue;
        const template = parsedTemplate.data as RecurringTemplate;

        if (!template.is_active || !template.auto_post) continue;
        if (!isValidTemplate(template)) continue;

        const due = computeDuePeriods(template, now);
        if (due.post.length === 0) {
          templateReports.push({ name: template.name, created: 0, skipped: 0 });
          continue;
        }

        let templateCreated = 0;
        for (const dateISO of due.post) {
          if (alreadyPosted(String(doc._id), dateISO)) continue;
          const payload = ExpenseSchema.parse({
            amount: template.cost,
            currency: template.currency,
            description: template.name,
            account: settings.defaultAccount,
            category: template.category,
            tags: ["recurring"],
            date: dateISO,
            type: "expense",
            is_recurring: true,
            recurring_source_id: String(doc._id),
          });

          await contentColl.insertOne({
            module_type: "expense",
            is_public: false,
            created_at: now.toISOString(),
            updated_at: now.toISOString(),
            payload,
          } as Omit<ContentDocument, "_id"> as ContentDocument);
          templateCreated += 1;
        }

        const lastKey = periodKey(template.billing_cycle, due.lastPostedDate as string);
        await contentColl.updateOne(
          { _id: doc._id },
          {
            $set: {
              updated_at: now.toISOString(),
              "payload.next_renewal_date": due.nextRenewal,
              "payload.last_auto_post": {
                period_key: lastKey,
                posted_at: due.lastPostedDate,
              },
            },
          },
        );

        created += templateCreated;
        skipped += due.skipped;
        templateReports.push({
          name: template.name,
          created: templateCreated,
          skipped: due.skipped,
        });
      } catch (templateError) {
        // One malformed template must not fail the whole sweep.
        console.error("auto-post: failed to process template:", templateError);
      }
    }

    return ApiSuccess({ created, skipped, templates: templateReports });
  } catch (error) {
    console.error("POST /api/expenses/auto-post failed:", error);
    return ApiError("Recurring auto-post sweep failed", 500);
  }
}
