/**
 * Recurring expenses CLI adapter (`recurring_expense`).
 */

import { z } from "zod";
import { RecurringExpenseSchema } from "@/lib/schemas";
import type { ContentDocument } from "@/lib/types";
import { shiftRenewalDate } from "@/modules/recurring-expenses/analytics";
import type { BillingCycle } from "@/modules/recurring-expenses/types";
import { CliErrors, zodDetails } from "../errors";
import {
  conditionFilter,
  contentIdValid,
  decodeCursor,
  fetchContentPage,
  filterFingerprint,
  parseLimit,
  projectRecord,
  recordVersion,
  stripUndefinedDeep,
  type ContentRecord,
} from "../version";
import {
  casUpdateRecord,
  CliDateInputSchema,
  createContentAdapter,
  loadTypedRecord,
  matchesSearchFields,
  normalizeCliDate,
  paginateFilteredRecords,
  parseBooleanFilter,
  parseDeclaredFilters,
  parseEnumFilter,
  PROTECTED_RECORD_FIELDS,
  withNormalizedId,
  type ContentActionContext,
} from "./content";

const BILLING_CYCLES = [
  "monthly",
  "yearly",
  "weekly",
  "daily",
  "quarterly",
] as const;

export const RecurringExpenseCreateInputSchema = RecurringExpenseSchema.extend({
  next_renewal_date: CliDateInputSchema,
}).strict();

export const RecurringExpenseUpdateInputSchema =
  RecurringExpenseCreateInputSchema.partial()
    .strict()
    .refine(
      (value) => Object.keys(value).length > 0,
      "Provide at least one field to update.",
    );

export const RecurringShiftInputSchema = z
  .object({
    steps: z
      .number()
      .int()
      .refine(
        (n) => n !== 0 && Math.abs(n) <= 120,
        "steps must be a non-zero integer between -120 and 120.",
      ),
  })
  .strict();

export const RecurringReorderInputSchema = z
  .object({
    ids: z
      .array(
        z
          .string()
          .trim()
          .regex(/^[a-f\d]{24}$/i, "Invalid record id."),
      )
      .min(1)
      .max(200),
  })
  .strict();

function normalizeRecurringDates(
  input: Record<string, unknown>,
): Record<string, unknown> {
  if (typeof input.next_renewal_date !== "string") return input;
  return {
    ...input,
    next_renewal_date: normalizeCliDate(input.next_renewal_date, "start"),
  };
}

export function createRecurringExpensesAdapter() {
  const crud = createContentAdapter({
    resource: "recurring-expenses",
    contentType: "recurring_expense",
  });

  async function shiftRecordRenewal(ctx: ContentActionContext, steps: number) {
    const record = await loadTypedRecord(ctx.db, "recurring_expense", ctx.id);
    const payload = { ...(record.payload as Record<string, unknown>) };
    const cycle = payload.billing_cycle as BillingCycle;
    const currentDate = new Date(String(payload.next_renewal_date ?? ""));
    if (!cycle || Number.isNaN(currentDate.getTime())) {
      throw CliErrors.invalidInput(
        "Recurring expense lacks a valid billing_cycle or next_renewal_date.",
      );
    }
    let nextDate = currentDate;
    const direction = steps > 0 ? 1 : -1;
    for (let i = 0; i < Math.abs(steps); i++) {
      nextDate = shiftRenewalDate(nextDate, cycle, direction);
    }
    payload.next_renewal_date = nextDate.toISOString();
    return {
      data: await casUpdateRecord(ctx.db, record, ctx.body?.version, {
        payload,
      }),
    };
  }

  return {
    ...crud,
    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, [
        "active",
        "cycle",
        "category",
        "currency",
        "auto_post",
        "search",
      ]);
      const active = parseBooleanFilter("active", filters.active);
      const autoPost = parseBooleanFilter("auto_post", filters.auto_post);
      const cycle = parseEnumFilter("cycle", filters.cycle, BILLING_CYCLES);

      const fingerprint = filterFingerprint(filters);
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(
            ctx.query.get("cursor") as string,
            "recurring-expenses",
            fingerprint,
          )
        : undefined;

      const extraFilter: Record<string, unknown> = {};
      if (active !== undefined) extraFilter["payload.is_active"] = active;
      if (autoPost !== undefined) extraFilter["payload.auto_post"] = autoPost;
      if (cycle) extraFilter["payload.billing_cycle"] = cycle;
      if (filters.currency) {
        extraFilter["payload.currency"] = filters.currency.trim().toUpperCase();
      }
      if (filters.category) extraFilter["payload.category"] = filters.category;

      if (!filters.search) {
        const { records, nextCursor } = await fetchContentPage(ctx.db, {
          resource: "recurring-expenses",
          moduleType: "recurring_expense",
          limit,
          cursor,
          fingerprint,
          extraFilter,
        });
        return {
          data: records.map((r) => projectRecord(withNormalizedId(r))),
          nextCursor,
        };
      }

      const all = (await ctx.db
        .collection<ContentRecord>("content")
        .find({ module_type: "recurring_expense", ...extraFilter })
        .toArray()) as ContentRecord[];
      const matched = all.filter((record) => {
        const p = (record.payload ?? {}) as Record<string, unknown>;
        return matchesSearchFields(
          [p.name, p.category, p.notes, p.url],
          filters.search,
        );
      });
      return paginateFilteredRecords(matched, {
        resource: "recurring-expenses",
        limit,
        cursor,
        fingerprint,
      });
    },

    async create(ctx: ContentActionContext) {
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw CliErrors.invalidInput(
          "A JSON body with an `input` object is required.",
        );
      }
      const parsedInput = RecurringExpenseCreateInputSchema.safeParse(input);
      if (!parsedInput.success) {
        throw CliErrors.validationFailed(
          "Recurring expense failed validation.",
          zodDetails(parsedInput.error),
        );
      }
      const normalized = normalizeRecurringDates(
        parsedInput.data as Record<string, unknown>,
      );
      const parsed = RecurringExpenseSchema.safeParse(normalized);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Recurring expense failed schema validation.",
          zodDetails(parsed.error),
        );
      }
      return crud.create({
        ...ctx,
        body: { input: parsed.data as Record<string, unknown> },
      });
    },

    async update(ctx: ContentActionContext) {
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw CliErrors.invalidInput(
          "A JSON body with an `input` object is required.",
        );
      }
      for (const field of Object.keys(input)) {
        if (PROTECTED_RECORD_FIELDS.has(field)) {
          throw CliErrors.invalidInput(
            `Field "${field}" is not writable through the CLI.`,
          );
        }
      }
      const parsedPartial = RecurringExpenseUpdateInputSchema.safeParse(input);
      if (!parsedPartial.success) {
        throw CliErrors.validationFailed(
          "Recurring expense update failed validation.",
          zodDetails(parsedPartial.error),
        );
      }
      const normalized = normalizeRecurringDates(
        parsedPartial.data as Record<string, unknown>,
      );
      return crud.update({
        ...ctx,
        body: { version: ctx.body?.version, input: normalized },
      });
    },

    async renew(ctx: ContentActionContext) {
      return shiftRecordRenewal(ctx, 1);
    },

    async "undo-renew"(ctx: ContentActionContext) {
      return shiftRecordRenewal(ctx, -1);
    },

    async "shift-renewal"(ctx: ContentActionContext) {
      const parsed = RecurringShiftInputSchema.safeParse(ctx.body?.input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Shift renewal input failed validation.",
          zodDetails(parsed.error),
        );
      }
      return shiftRecordRenewal(ctx, parsed.data.steps);
    },

    async duplicate(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, "recurring_expense", ctx.id);
      const base = { ...(record.payload as Record<string, unknown>) };
      const rawName = String(base.name ?? "Subscription").trim();
      const maxPrefix = 100 - " (Copy)".length;
      const copyName = `${rawName.slice(0, maxPrefix).trim()} (Copy)`;
      delete base.last_auto_post;
      base.name = copyName;

      const parsed = RecurringExpenseSchema.safeParse(base);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Duplicated recurring expense failed validation.",
          zodDetails(parsed.error),
        );
      }
      const now = new Date().toISOString();
      const storedPayload = stripUndefinedDeep(parsed.data);
      const doc: Omit<ContentDocument, "_id"> = {
        module_type: "recurring_expense",
        is_public: false,
        created_at: now,
        updated_at: now,
        payload: storedPayload,
      };
      const res = await ctx.db.collection("content").insertOne(doc as never);
      return {
        data: {
          id: String(res.insertedId),
          version: recordVersion({
            payload: storedPayload,
            is_public: false,
            created_at: now,
            updated_at: now,
          }),
          is_public: false,
          created_at: now,
          updated_at: now,
          payload: storedPayload,
        },
        status: 201,
      };
    },

    async reorder(ctx: ContentActionContext) {
      const parsed = RecurringReorderInputSchema.safeParse(ctx.body?.input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Reorder input failed validation.",
          zodDetails(parsed.error),
        );
      }
      const uniqueIds = new Set(parsed.data.ids);
      if (uniqueIds.size !== parsed.data.ids.length) {
        throw CliErrors.invalidInput("ids must not contain duplicates.");
      }
      const loaded: ContentRecord[] = [];
      for (const id of parsed.data.ids) {
        if (!contentIdValid(id)) {
          throw CliErrors.invalidInput(`Invalid record id: ${id}`);
        }
        loaded.push(await loadTypedRecord(ctx.db, "recurring_expense", id));
      }
      const now = new Date().toISOString();
      const col = ctx.db.collection("content");
      for (let i = 0; i < loaded.length; i++) {
        const rec = loaded[i];
        const nextPayload = stripUndefinedDeep({
          ...(rec.payload as Record<string, unknown>),
          order: i,
        });
        await col.findOneAndUpdate(
          conditionFilter(rec),
          { $set: { updated_at: now, payload: nextPayload } },
          { returnDocument: "after" },
        );
      }
      return {
        data: { updatedCount: loaded.length, ids: parsed.data.ids },
      };
    },
  };
}
