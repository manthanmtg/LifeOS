/**
 * Warranty CLI adapter (`warranty_item`).
 *
 * Permanent deletes are intentionally ineligible — archive/unarchive instead.
 */

import { randomUUID } from "node:crypto";
import { ObjectId, type Db } from "mongodb";
import { z } from "zod";
import { WarrantyItemInputSchema, WarrantyItemSchema } from "@/lib/schemas";
import type { ContentDocument } from "@/lib/types";
import { CliErrors, zodDetails } from "../errors";
import {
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
  loadTypedRecord,
  matchesSearchFields,
  paginateFilteredRecords,
  parseDeclaredFilters,
  parseEnumFilter,
  PROTECTED_RECORD_FIELDS,
  withNormalizedId,
  type ContentActionContext,
} from "./content";

const ARCHIVED_FILTERS = ["false", "true", "all"] as const;
const WARRANTY_CATEGORIES = [
  "appliance",
  "electronics",
  "computer",
  "mobile",
  "home",
  "other",
] as const;
const OWNERSHIP_STATUSES = ["owned", "sold", "retired"] as const;

export const WarrantyCreateInputSchema = WarrantyItemInputSchema;

// Unwrap ZodDefault before marking fields optional so Zod v4 does not
// inject defaults (like `coverages: []` or `category: "other"`) for omitted
// keys during partial updates.
const WarrantyUpdateShape = Object.fromEntries(
  Object.entries(WarrantyItemInputSchema.shape).map(([key, schema]) => [
    key,
    (schema instanceof z.ZodDefault ? schema.unwrap() : schema).optional(),
  ]),
) as {
  [K in keyof typeof WarrantyItemInputSchema.shape]: z.ZodOptional<
    (typeof WarrantyItemInputSchema.shape)[K] extends z.ZodDefault<infer Inner>
      ? Inner
      : (typeof WarrantyItemInputSchema.shape)[K]
  >;
};

export const WarrantyUpdateInputSchema = z
  .object(WarrantyUpdateShape)
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to update.",
  );

async function resolveLinkedBills(db: Db, billIds: string[]) {
  if (billIds.length === 0) return [];
  const bills = await db
    .collection("content")
    .find({
      module_type: "bill",
      _id: { $in: billIds.map((id) => new ObjectId(id)) },
    })
    .toArray();
  const byId = new Map(bills.map((b) => [String(b._id), b]));
  return billIds.map((billId) => {
    const bill = byId.get(billId);
    if (!bill) {
      throw CliErrors.recordNotFound(
        "bills",
        `Linked bill ${billId} not found.`,
      );
    }
    return {
      id: randomUUID(),
      bill_id: billId,
      name_snapshot: String(
        (bill.payload as { name?: string })?.name ?? "Linked bill",
      ).slice(0, 200),
    };
  });
}

export function createWarrantyAdapter() {
  return {
    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, [
        "archived",
        "category",
        "ownership",
        "search",
      ]);
      const archived = parseEnumFilter(
        "archived",
        filters.archived,
        ARCHIVED_FILTERS,
      );
      const category = parseEnumFilter(
        "category",
        filters.category,
        WARRANTY_CATEGORIES,
      );
      const ownership = parseEnumFilter(
        "ownership",
        filters.ownership,
        OWNERSHIP_STATUSES,
      );

      const fingerprint = filterFingerprint(filters);
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(
            ctx.query.get("cursor") as string,
            "warranty",
            fingerprint,
          )
        : undefined;

      const extraFilter: Record<string, unknown> = {};
      if (archived === "true") extraFilter["payload.archived"] = true;
      else if (archived === "false") extraFilter["payload.archived"] = false;
      if (category) extraFilter["payload.category"] = category;
      if (ownership) extraFilter["payload.ownership_status"] = ownership;

      if (!filters.search) {
        const { records, nextCursor } = await fetchContentPage(ctx.db, {
          resource: "warranty",
          moduleType: "warranty_item",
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
        .find({ module_type: "warranty_item", ...extraFilter })
        .toArray()) as ContentRecord[];
      const matched = all.filter((record) => {
        const p = (record.payload ?? {}) as Record<string, unknown>;
        return matchesSearchFields(
          [
            p.name,
            p.brand,
            p.model,
            p.serial_number,
            p.location,
            p.seller,
            p.notes,
          ],
          filters.search,
        );
      });
      return paginateFilteredRecords(matched, {
        resource: "warranty",
        limit,
        cursor,
        fingerprint,
      });
    },

    async get(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, "warranty_item", ctx.id);
      return { data: projectRecord(record) };
    },

    async create(ctx: ContentActionContext) {
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw CliErrors.invalidInput(
          "A JSON body with an `input` object is required.",
        );
      }
      const parsedInput = WarrantyCreateInputSchema.safeParse(input);
      if (!parsedInput.success) {
        throw CliErrors.validationFailed(
          "Warranty item failed validation.",
          zodDetails(parsedInput.error),
        );
      }

      const {
        linked_bill_ids,
        removed_bill_link_ids: _ignored,
        ...rest
      } = parsedInput.data;
      void _ignored;
      const linkedBills = await resolveLinkedBills(ctx.db, linked_bill_ids);
      const candidate = {
        ...rest,
        warranty_key: randomUUID(),
        revision: 1,
        archived: false,
        linked_bills: linkedBills,
      };
      const verified = WarrantyItemSchema.safeParse(candidate);
      if (!verified.success) {
        throw CliErrors.validationFailed(
          "Warranty item failed schema validation.",
          zodDetails(verified.error),
        );
      }

      const now = new Date().toISOString();
      const storedPayload = stripUndefinedDeep(verified.data);
      const doc: Omit<ContentDocument, "_id"> = {
        module_type: "warranty_item",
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
      const record = await loadTypedRecord(ctx.db, "warranty_item", ctx.id);
      const current = record.payload as Record<string, unknown>;
      if (current.archived === true) {
        throw CliErrors.conflict(
          "Restore this warranty item before editing it.",
        );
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
      const parsedPartial = WarrantyUpdateInputSchema.safeParse(input);
      if (!parsedPartial.success) {
        throw CliErrors.validationFailed(
          "Warranty update failed validation.",
          zodDetails(parsedPartial.error),
        );
      }

      const {
        linked_bill_ids = [],
        removed_bill_link_ids = [],
        ...editablePatch
      } = parsedPartial.data;

      let linkedBills = Array.isArray(current.linked_bills)
        ? [
            ...(current.linked_bills as Array<{
              id: string;
              bill_id: string | null;
              name_snapshot: string;
            }>),
          ]
        : [];
      if (removed_bill_link_ids.length > 0) {
        const removeSet = new Set(removed_bill_link_ids);
        linkedBills = linkedBills.filter((l) => !removeSet.has(l.id));
      }
      if (linked_bill_ids.length > 0) {
        const existingBillIds = new Set(
          linkedBills.map((l) => l.bill_id).filter(Boolean),
        );
        const freshIds = linked_bill_ids.filter(
          (id) => !existingBillIds.has(id),
        );
        const freshLinks = await resolveLinkedBills(ctx.db, freshIds);
        linkedBills.push(...freshLinks);
      }

      const merged = {
        ...current,
        ...editablePatch,
        warranty_key: current.warranty_key,
        archived: false,
        revision: Number(current.revision ?? 0) + 1,
        linked_bills: linkedBills,
      };
      const verified = WarrantyItemSchema.safeParse(merged);
      if (!verified.success) {
        throw CliErrors.validationFailed(
          "Updated warranty item failed schema validation.",
          zodDetails(verified.error),
        );
      }
      return {
        data: await casUpdateRecord(ctx.db, record, ctx.body?.version, {
          payload: verified.data as Record<string, unknown>,
        }),
      };
    },

    async archive(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, "warranty_item", ctx.id);
      const current = record.payload as Record<string, unknown>;
      const nextPayload = {
        ...current,
        archived: true,
        revision: Number(current.revision ?? 0) + 1,
      };
      const verified = WarrantyItemSchema.safeParse(nextPayload);
      if (!verified.success) {
        throw CliErrors.validationFailed(
          "Warranty item failed schema validation.",
          zodDetails(verified.error),
        );
      }
      return {
        data: await casUpdateRecord(ctx.db, record, ctx.body?.version, {
          payload: verified.data as Record<string, unknown>,
        }),
      };
    },

    async unarchive(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, "warranty_item", ctx.id);
      const current = record.payload as Record<string, unknown>;
      const nextPayload = {
        ...current,
        archived: false,
        revision: Number(current.revision ?? 0) + 1,
      };
      const verified = WarrantyItemSchema.safeParse(nextPayload);
      if (!verified.success) {
        throw CliErrors.validationFailed(
          "Warranty item failed schema validation.",
          zodDetails(verified.error),
        );
      }
      return {
        data: await casUpdateRecord(ctx.db, record, ctx.body?.version, {
          payload: verified.data as Record<string, unknown>,
        }),
      };
    },
  };
}
