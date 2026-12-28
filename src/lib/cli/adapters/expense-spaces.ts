/**
 * Expense Spaces CLI adapter (`expense-spaces` + `expense-spaces.entries`).
 */

import { randomUUID } from "node:crypto";
import { ObjectId, type Db } from "mongodb";
import { z } from "zod";
import {
  CalendarDateSchema,
  ExpenseSpaceCreateInputSchema,
  ExpenseSpaceEntryInputSchema,
  ExpenseSpaceEntrySchema,
  ExpenseSpaceSchema,
  ExpenseSpaceUpdateInputSchema,
  ObjectIdStringSchema,
} from "@/lib/schemas";
import { calculateExpenseSpaceAnalytics } from "@/lib/expense-spaces/analytics";
import {
  buildExpenseSpaceReport,
  createExpenseSpaceReportFilename,
} from "@/lib/expense-spaces/report";
import { renderExpenseSpaceReportPdf } from "@/lib/expense-spaces/report-pdf";
import {
  currencyChangeError,
  findTaxonomyRemovalConflicts,
  normalizeDisplayName,
  normalizeName,
  validateTaxonomySelection,
} from "@/lib/expense-spaces/validation";
import type { ContentDocument } from "@/lib/types";
import type {
  ExpenseSpaceCategory,
  ExpenseSpaceEntryPayload,
  ExpenseSpacePayload,
} from "@/modules/expense-spaces/types";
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
  versionFormatValid,
  type ContentRecord,
} from "../version";
import {
  casUpdateRecord,
  loadTypedRecord,
  matchesSearchFields,
  paginateFilteredRecords,
  parseDeclaredFilters,
  parseEnumFilter,
  PROTECTED_RECORD_FIELDS,
  withNormalizedId,
  type ContentActionContext,
} from "./content";

const PAYMENT_METHODS = [
  "Cash",
  "Debit Card",
  "Credit Card",
  "Bank Transfer",
  "UPI",
  "Cheque",
  "Other",
] as const;

const SPACE_STATUSES = ["active", "archived", "all"] as const;

export const CliExpenseSpaceCreateInputSchema = ExpenseSpaceCreateInputSchema;

const {
  expected_updated_at: _omitExpectedUpdatedAt,
  ...expenseSpaceEditableFields
} = ExpenseSpaceUpdateInputSchema.shape;
void _omitExpectedUpdatedAt;

export const CliExpenseSpaceUpdateInputSchema = z
  .object(expenseSpaceEditableFields)
  .partial()
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to update.",
  );

export const CliExpenseSpaceAnalyticsInputSchema = z
  .object({
    date_from: CalendarDateSchema.optional(),
    date_to: CalendarDateSchema.optional(),
  })
  .strict()
  .refine(
    ({ date_from, date_to }) => !date_from || !date_to || date_from <= date_to,
    {
      path: ["date_to"],
      message: "date_to must not be before date_from",
    },
  );

export const CliExpenseSpaceEntryCreateInputSchema =
  ExpenseSpaceEntryInputSchema.extend({
    space_id: ObjectIdStringSchema.optional(),
  }).strict();

export const CliExpenseSpaceEntryUpdateInputSchema =
  ExpenseSpaceEntryInputSchema.partial()
    .strict()
    .refine(
      (value) => Object.keys(value).length > 0,
      "Provide at least one field to update.",
    );

function normalizeSpaceCategories(
  rawCategories: Array<{
    id?: string;
    name: string;
    is_active: boolean;
    subcategories: Array<{ id?: string; name: string; is_active: boolean }>;
  }>,
): ExpenseSpaceCategory[] {
  if (rawCategories.length === 0) {
    return [
      { id: randomUUID(), name: "Other", is_active: true, subcategories: [] },
    ];
  }
  return rawCategories.map((cat) => ({
    id: cat.id || randomUUID(),
    name: normalizeDisplayName(cat.name),
    is_active: cat.is_active,
    subcategories: cat.subcategories.map((sub) => ({
      id: sub.id || randomUUID(),
      name: normalizeDisplayName(sub.name),
      is_active: sub.is_active,
    })),
  }));
}

async function loadSpaceByIdOrKey(db: Db, id: string): Promise<ContentRecord> {
  if (contentIdValid(id)) {
    return loadTypedRecord(db, "expense_space", id);
  }
  const byKey = await db.collection("content").findOne({
    module_type: "expense_space",
    "payload.space_key": id,
  });
  if (!byKey) {
    throw CliErrors.recordNotFound(
      "expense-spaces",
      "Expense space not found.",
    );
  }
  return byKey as ContentRecord;
}

export function createExpenseSpacesAdapter() {
  return {
    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, [
        "status",
        "currency",
        "search",
      ]);
      const status = parseEnumFilter("status", filters.status, SPACE_STATUSES);

      const fingerprint = filterFingerprint(filters);
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(
            ctx.query.get("cursor") as string,
            "expense-spaces",
            fingerprint,
          )
        : undefined;

      const extraFilter: Record<string, unknown> = {};
      if (status && status !== "all") extraFilter["payload.status"] = status;
      if (filters.currency) {
        extraFilter["payload.currency"] = filters.currency.trim().toUpperCase();
      }

      if (!filters.search) {
        const { records, nextCursor } = await fetchContentPage(ctx.db, {
          resource: "expense-spaces",
          moduleType: "expense_space",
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
        .find({ module_type: "expense_space", ...extraFilter })
        .toArray()) as ContentRecord[];
      const matched = all.filter((record) => {
        const p = (record.payload ?? {}) as Record<string, unknown>;
        return matchesSearchFields(
          [p.name, p.description, p.currency],
          filters.search,
        );
      });
      return paginateFilteredRecords(matched, {
        resource: "expense-spaces",
        limit,
        cursor,
        fingerprint,
      });
    },

    async get(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, "expense_space", ctx.id);
      return { data: projectRecord(record) };
    },

    async create(ctx: ContentActionContext) {
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw CliErrors.invalidInput(
          "A JSON body with an `input` object is required.",
        );
      }
      const parsedInput = CliExpenseSpaceCreateInputSchema.safeParse(input);
      if (!parsedInput.success) {
        throw CliErrors.validationFailed(
          "Expense space failed validation.",
          zodDetails(parsedInput.error),
        );
      }
      const normalizedName = normalizeName(parsedInput.data.name);
      const allSpaces = await ctx.db
        .collection("content")
        .find({ module_type: "expense_space" })
        .toArray();
      if (
        allSpaces.some(
          (doc) =>
            normalizeName(
              String((doc.payload as { name?: string })?.name ?? ""),
            ) === normalizedName,
        )
      ) {
        throw CliErrors.conflict(
          "An expense space with this name already exists.",
        );
      }

      const payload: ExpenseSpacePayload = {
        space_key: randomUUID(),
        name: normalizeDisplayName(parsedInput.data.name),
        description: parsedInput.data.description,
        currency: parsedInput.data.currency,
        number_format: parsedInput.data.number_format,
        budget: parsedInput.data.budget,
        status: "active",
        categories: normalizeSpaceCategories(parsedInput.data.categories),
      };
      const verified = ExpenseSpaceSchema.safeParse(payload);
      if (!verified.success) {
        throw CliErrors.validationFailed(
          "Expense space failed schema validation.",
          zodDetails(verified.error),
        );
      }

      const now = new Date().toISOString();
      const storedPayload = stripUndefinedDeep(verified.data);
      const doc: Omit<ContentDocument, "_id"> = {
        module_type: "expense_space",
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

    async update(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, "expense_space", ctx.id);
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
      const parsedPartial = CliExpenseSpaceUpdateInputSchema.safeParse(input);
      if (!parsedPartial.success) {
        throw CliErrors.validationFailed(
          "Expense space update failed validation.",
          zodDetails(parsedPartial.error),
        );
      }

      const current = record.payload as ExpenseSpacePayload;
      const nextPayload = {
        ...current,
        ...parsedPartial.data,
        space_key: current.space_key,
        name:
          parsedPartial.data.name !== undefined
            ? normalizeDisplayName(parsedPartial.data.name)
            : current.name,
      };

      const targetName = normalizeName(nextPayload.name);
      const siblings = await ctx.db
        .collection("content")
        .find({ module_type: "expense_space" })
        .toArray();
      if (
        siblings.some(
          (doc) =>
            String(doc._id) !== String(record._id) &&
            normalizeName(
              String((doc.payload as { name?: string })?.name ?? ""),
            ) === targetName,
        )
      ) {
        throw CliErrors.conflict(
          "An expense space with this name already exists.",
        );
      }

      const entries = (await ctx.db
        .collection("content")
        .find({
          module_type: "expense_space_entry",
          "payload.space_key": current.space_key,
        })
        .toArray()) as ContentRecord[];

      const currErr = currencyChangeError(
        current.currency,
        nextPayload.currency,
        entries.length,
      );
      if (currErr) {
        throw CliErrors.conflict(currErr);
      }

      const used = {
        categoryIds: new Set(
          entries.map((e) =>
            String((e.payload as { category_id?: string }).category_id ?? ""),
          ),
        ),
        subcategoryIds: new Set(
          entries
            .map(
              (e) => (e.payload as { subcategory_id?: string }).subcategory_id,
            )
            .filter((v): v is string => typeof v === "string"),
        ),
      };
      const conflicts = findTaxonomyRemovalConflicts(
        current.categories,
        nextPayload.categories,
        used,
      );
      if (conflicts.length > 0) {
        throw CliErrors.conflict(conflicts[0]);
      }

      const validated = ExpenseSpaceSchema.safeParse(nextPayload);
      if (!validated.success) {
        throw CliErrors.validationFailed(
          "Merged expense space failed schema validation.",
          zodDetails(validated.error),
        );
      }
      return {
        data: await casUpdateRecord(ctx.db, record, ctx.body?.version, {
          payload: validated.data as Record<string, unknown>,
        }),
      };
    },

    async delete(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, "expense_space", ctx.id);
      if (!versionFormatValid(ctx.body?.version)) {
        throw CliErrors.invalidInput(
          "An observed `version` token is required for deletes.",
        );
      }
      if (recordVersion(record) !== ctx.body?.version) {
        throw CliErrors.conflict(
          "The record changed since it was observed. Get the current record and retry.",
        );
      }
      const deleted = await ctx.db
        .collection("content")
        .findOneAndDelete(conditionFilter(record));
      if (!deleted) {
        throw CliErrors.conflict(
          "The record changed since it was observed. Get the current record and retry.",
        );
      }

      const spaceKey = String(
        (record.payload as { space_key?: string }).space_key ?? "",
      );
      if (spaceKey) {
        await ctx.db.collection("content").deleteMany({
          module_type: "expense_space_entry",
          "payload.space_key": spaceKey,
        });
        await ctx.db.collection("content").deleteMany({
          module_type: "expense_space_document",
          "payload.space_key": spaceKey,
        });
      }
      await ctx.db
        .collection("expense_space_shares")
        .deleteMany({ _id: new ObjectId(ctx.id!) });

      return { data: { id: ctx.id, deleted: true } };
    },

    async analytics(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, "expense_space", ctx.id);
      const parsed = CliExpenseSpaceAnalyticsInputSchema.safeParse(
        ctx.body?.input ?? {},
      );
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Analytics filter failed validation.",
          zodDetails(parsed.error),
        );
      }
      const space = record.payload as ExpenseSpacePayload;
      const entries = await ctx.db
        .collection("content")
        .find({
          module_type: "expense_space_entry",
          "payload.space_key": space.space_key,
        })
        .toArray();
      const analytics = calculateExpenseSpaceAnalytics({
        scope: "space",
        currency: space.currency,
        spaceId: String(record._id),
        dateFrom: parsed.data.date_from,
        dateTo: parsed.data.date_to,
        spaces: [
          {
            id: String(record._id),
            spaceKey: space.space_key,
            name: space.name,
            currency: space.currency,
            categories: space.categories,
          },
        ],
        entries: entries.map((e) => {
          const p = e.payload as ExpenseSpaceEntryPayload;
          return {
            id: String(e._id),
            spaceKey: p.space_key,
            amount: p.amount,
            currency: p.currency,
            description: p.description,
            paidTo: p.paid_to,
            categoryId: p.category_id,
            subcategoryId: p.subcategory_id,
            paymentMethod: p.payment_method,
            date: p.date,
          };
        }),
      });
      return {
        data: {
          spaceId: String(record._id),
          spaceName: space.name,
          currency: space.currency,
          no_conversion: true,
          analytics,
        },
      };
    },

    async "report-download"(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, "expense_space", ctx.id);
      const space = record.payload as ExpenseSpacePayload;
      const entries = await ctx.db
        .collection("content")
        .find({
          module_type: "expense_space_entry",
          "payload.space_key": space.space_key,
        })
        .toArray();
      const generatedAt = new Date();
      const report = buildExpenseSpaceReport({
        space: { _id: String(record._id), payload: space },
        entries: entries.map((e) => ({
          _id: String(e._id),
          payload: e.payload as ExpenseSpaceEntryPayload,
        })),
        generatedAt,
      });
      const pdfBytes = renderExpenseSpaceReportPdf(report);
      const filename = createExpenseSpaceReportFilename(
        space.name,
        generatedAt,
      );
      return {
        data: {
          filename,
          content_type: "application/pdf",
          size: pdfBytes.byteLength,
          encoding: "base64",
          data: Buffer.from(pdfBytes).toString("base64"),
        },
      };
    },
  };
}

export function createExpenseSpaceEntriesAdapter() {
  return {
    async list(ctx: ContentActionContext & { parentId?: string }) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, [
        "space_id",
        "category_id",
        "subcategory_id",
        "payment_method",
        "paid_to",
        "from",
        "to",
        "search",
      ]);
      const paymentMethod = parseEnumFilter(
        "payment_method",
        filters.payment_method,
        PAYMENT_METHODS,
      );
      if (filters.from && !CalendarDateSchema.safeParse(filters.from).success) {
        throw CliErrors.invalidInput(
          "from must be a valid YYYY-MM-DD calendar date.",
        );
      }
      if (filters.to && !CalendarDateSchema.safeParse(filters.to).success) {
        throw CliErrors.invalidInput(
          "to must be a valid YYYY-MM-DD calendar date.",
        );
      }
      if (filters.from && filters.to && filters.from > filters.to) {
        throw CliErrors.invalidInput("from must not be after to.");
      }

      const fingerprint = filterFingerprint({
        ...filters,
        ...(ctx.parentId ? { parentId: ctx.parentId } : {}),
      });
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(
            ctx.query.get("cursor") as string,
            "expense-spaces.entries",
            fingerprint,
          )
        : undefined;

      const extraFilter: Record<string, unknown> = {};
      const spaceRef = ctx.parentId ?? filters.space_id;
      if (spaceRef) {
        const parent = await loadSpaceByIdOrKey(ctx.db, spaceRef);
        extraFilter["payload.space_key"] = String(
          (parent.payload as { space_key: string }).space_key,
        );
      }
      if (filters.category_id) {
        extraFilter["payload.category_id"] = filters.category_id;
      }
      if (filters.subcategory_id) {
        extraFilter["payload.subcategory_id"] = filters.subcategory_id;
      }
      if (paymentMethod) {
        extraFilter["payload.payment_method"] = paymentMethod;
      }
      if (filters.from || filters.to) {
        const range: Record<string, string> = {};
        if (filters.from) range.$gte = filters.from;
        if (filters.to) range.$lte = filters.to;
        extraFilter["payload.date"] = range;
      }

      if (!filters.search && !filters.paid_to) {
        const { records, nextCursor } = await fetchContentPage(ctx.db, {
          resource: "expense-spaces.entries",
          moduleType: "expense_space_entry",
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
        .find({ module_type: "expense_space_entry", ...extraFilter })
        .toArray()) as ContentRecord[];
      const targetPaidTo = filters.paid_to
        ? normalizeName(filters.paid_to)
        : null;
      const matched = all.filter((record) => {
        const p = (record.payload ?? {}) as Record<string, unknown>;
        if (
          targetPaidTo &&
          normalizeName(String(p.paid_to ?? "")) !== targetPaidTo
        ) {
          return false;
        }
        const tags = Array.isArray(p.tags) ? (p.tags as unknown[]) : [];
        return matchesSearchFields(
          [p.description, p.paid_to, p.reference, p.notes, ...tags],
          filters.search,
        );
      });
      return paginateFilteredRecords(matched, {
        resource: "expense-spaces.entries",
        limit,
        cursor,
        fingerprint,
      });
    },

    async get(ctx: ContentActionContext) {
      const record = await loadTypedRecord(
        ctx.db,
        "expense_space_entry",
        ctx.id,
      );
      return { data: projectRecord(record) };
    },

    async create(ctx: ContentActionContext & { parentId?: string }) {
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw CliErrors.invalidInput(
          "A JSON body with an `input` object is required.",
        );
      }
      const parsedInput =
        CliExpenseSpaceEntryCreateInputSchema.safeParse(input);
      if (!parsedInput.success) {
        throw CliErrors.validationFailed(
          "Expense space entry failed validation.",
          zodDetails(parsedInput.error),
        );
      }
      const { space_id, ...entryInput } = parsedInput.data;
      const spaceRef = ctx.parentId ?? space_id;
      if (!spaceRef) {
        throw CliErrors.invalidInput(
          "Provide --parent-id <space_id> or input.space_id.",
        );
      }
      const parentRecord = await loadSpaceByIdOrKey(ctx.db, spaceRef);
      const parent = parentRecord.payload as ExpenseSpacePayload;
      if (parent.status === "archived") {
        throw CliErrors.conflict("Cannot add entries to an archived space.");
      }

      const tax = validateTaxonomySelection(
        parent.categories,
        entryInput.category_id,
        entryInput.subcategory_id,
      );
      if (!tax.success) {
        throw CliErrors.validationFailed(tax.error, []);
      }

      const fullPayload = {
        ...entryInput,
        paid_to: normalizeDisplayName(entryInput.paid_to),
        space_key: parent.space_key,
        currency: parent.currency,
      };
      const verified = ExpenseSpaceEntrySchema.safeParse(fullPayload);
      if (!verified.success) {
        throw CliErrors.validationFailed(
          "Expense space entry failed schema validation.",
          zodDetails(verified.error),
        );
      }

      const now = new Date().toISOString();
      const storedPayload = stripUndefinedDeep(verified.data);
      const doc: Omit<ContentDocument, "_id"> = {
        module_type: "expense_space_entry",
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

    async update(ctx: ContentActionContext) {
      const record = await loadTypedRecord(
        ctx.db,
        "expense_space_entry",
        ctx.id,
      );
      const current = record.payload as ExpenseSpaceEntryPayload;
      const parentRecord = await loadSpaceByIdOrKey(ctx.db, current.space_key);
      const parent = parentRecord.payload as ExpenseSpacePayload;
      if (parent.status === "archived") {
        throw CliErrors.conflict("Cannot edit entries in an archived space.");
      }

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
      const parsedPartial =
        CliExpenseSpaceEntryUpdateInputSchema.safeParse(input);
      if (!parsedPartial.success) {
        throw CliErrors.validationFailed(
          "Expense space entry update failed validation.",
          zodDetails(parsedPartial.error),
        );
      }

      const merged = {
        ...current,
        ...parsedPartial.data,
        space_key: parent.space_key,
        currency: parent.currency,
      };
      if (parsedPartial.data.paid_to !== undefined) {
        merged.paid_to = normalizeDisplayName(parsedPartial.data.paid_to);
      }
      const tax = validateTaxonomySelection(
        parent.categories,
        merged.category_id,
        merged.subcategory_id,
        { allowInactive: true },
      );
      if (!tax.success) {
        throw CliErrors.validationFailed(tax.error, []);
      }
      const catChanged = merged.category_id !== current.category_id;
      const subChanged = merged.subcategory_id !== current.subcategory_id;
      if (catChanged && !tax.category.is_active) {
        throw CliErrors.validationFailed("Selected category is archived", []);
      }
      if (subChanged && tax.subcategory && !tax.subcategory.is_active) {
        throw CliErrors.validationFailed(
          "Selected subcategory is archived",
          [],
        );
      }

      const verified = ExpenseSpaceEntrySchema.safeParse(merged);
      if (!verified.success) {
        throw CliErrors.validationFailed(
          "Merged entry failed schema validation.",
          zodDetails(verified.error),
        );
      }

      return {
        data: await casUpdateRecord(ctx.db, record, ctx.body?.version, {
          payload: verified.data as Record<string, unknown>,
        }),
      };
    },

    async delete(ctx: ContentActionContext) {
      const record = await loadTypedRecord(
        ctx.db,
        "expense_space_entry",
        ctx.id,
      );
      const current = record.payload as ExpenseSpaceEntryPayload;
      const parentRecord = await loadSpaceByIdOrKey(ctx.db, current.space_key);
      if ((parentRecord.payload as ExpenseSpacePayload).status === "archived") {
        throw CliErrors.conflict(
          "Cannot delete entries from an archived space.",
        );
      }
      if (!versionFormatValid(ctx.body?.version)) {
        throw CliErrors.invalidInput(
          "An observed `version` token is required for deletes.",
        );
      }
      if (recordVersion(record) !== ctx.body?.version) {
        throw CliErrors.conflict(
          "The record changed since it was observed. Get the current record and retry.",
        );
      }
      const deleted = await ctx.db
        .collection("content")
        .findOneAndDelete(conditionFilter(record));
      if (!deleted) {
        throw CliErrors.conflict(
          "The record changed since it was observed. Get the current record and retry.",
        );
      }
      return { data: { id: ctx.id, deleted: true } };
    },
  };
}
