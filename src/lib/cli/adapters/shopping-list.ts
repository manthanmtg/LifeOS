/**
 * Shopping List CLI adapter (`shopping_list`).
 */

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ShoppingListSchema } from "@/lib/schemas";
import { parseSmartEntry } from "@/modules/shopping-list/helpers";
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
  CliDateInputSchema,
  createContentAdapter,
  loadTypedRecord,
  matchesSearchFields,
  normalizeCliDate,
  paginateFilteredRecords,
  parseBooleanFilter,
  parseDeclaredFilters,
  PROTECTED_RECORD_FIELDS,
  withNormalizedId,
  type ContentActionContext,
} from "./content";

const CliShoppingItemInputSchema = z
  .object({
    id: z.string().trim().min(1).max(100).optional(),
    name: z.string().trim().min(1, "Item name is required").max(100),
    quantity: z.string().trim().max(50).optional(),
    unit: z.string().trim().max(20).optional(),
    purchased: z.boolean().default(false),
  })
  .strict();

export const ShoppingCreateInputSchema = ShoppingListSchema.extend({
  items: z.array(CliShoppingItemInputSchema).default([]),
  completed_at: CliDateInputSchema.optional(),
}).strict();

export const ShoppingUpdateInputSchema = ShoppingCreateInputSchema.partial()
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to update.",
  );

export const ShoppingAddItemInputSchema = z
  .object({
    smart: z.string().trim().min(1).max(160).optional(),
    name: z.string().trim().min(1).max(100).optional(),
    quantity: z.string().trim().max(50).optional(),
    unit: z.string().trim().max(20).optional(),
    purchased: z.boolean().default(false),
  })
  .strict()
  .refine(
    (v) => Boolean(v.smart || v.name),
    "Provide either `smart` or `name` for the shopping item.",
  );

export const ShoppingUpdateItemInputSchema = z
  .object({
    item_id: z.string().trim().min(1).max(100),
    name: z.string().trim().min(1).max(100).optional(),
    quantity: z.string().trim().max(50).nullable().optional(),
    unit: z.string().trim().max(20).nullable().optional(),
    purchased: z.boolean().optional(),
  })
  .strict();

export const ShoppingCheckItemInputSchema = z
  .object({
    item_id: z.string().trim().min(1).max(100),
    purchased: z.boolean().optional(),
  })
  .strict();

export const ShoppingRemoveItemInputSchema = z
  .object({
    item_id: z.string().trim().min(1).max(100),
  })
  .strict();

interface ShoppingItemRecord {
  id: string;
  name: string;
  quantity?: string;
  unit?: string;
  purchased: boolean;
}

function normalizeShoppingPayload(
  raw: Record<string, unknown>,
): Record<string, unknown> {
  const next = { ...raw };
  if (typeof next.completed_at === "string") {
    next.completed_at = normalizeCliDate(next.completed_at, "start");
  }
  if (Array.isArray(next.items)) {
    next.items = next.items.map((item) => {
      if (!item || typeof item !== "object") return item;
      const obj = item as Record<string, unknown>;
      return {
        ...obj,
        id:
          typeof obj.id === "string" && obj.id.trim()
            ? obj.id.trim()
            : randomUUID(),
      };
    });
  }
  return next;
}

export function createShoppingListAdapter() {
  const crud = createContentAdapter({
    resource: "shopping-list",
    contentType: "shopping_list",
  });

  return {
    ...crud,
    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, ["completed", "search"]);
      const completed = parseBooleanFilter("completed", filters.completed);
      const fingerprint = filterFingerprint(filters);
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(
            ctx.query.get("cursor") as string,
            "shopping-list",
            fingerprint,
          )
        : undefined;
      const extraFilter: Record<string, unknown> = {};
      if (completed !== undefined) {
        extraFilter["payload.is_completed"] = completed;
      }

      if (!filters.search) {
        const { records, nextCursor } = await fetchContentPage(ctx.db, {
          resource: "shopping-list",
          moduleType: "shopping_list",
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
        .find({ module_type: "shopping_list", ...extraFilter })
        .toArray()) as ContentRecord[];
      const matched = all.filter((record) => {
        const p = (record.payload ?? {}) as Record<string, unknown>;
        const itemNames = Array.isArray(p.items)
          ? p.items.map((i) => (i as { name?: unknown }).name)
          : [];
        return matchesSearchFields(
          [p.title, p.notes, ...itemNames],
          filters.search,
        );
      });
      return paginateFilteredRecords(matched, {
        resource: "shopping-list",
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
      const parsedInput = ShoppingCreateInputSchema.safeParse(input);
      if (!parsedInput.success) {
        throw CliErrors.validationFailed(
          "Shopping list failed validation.",
          zodDetails(parsedInput.error),
        );
      }
      const normalized = normalizeShoppingPayload(
        parsedInput.data as Record<string, unknown>,
      );
      return crud.create({ ...ctx, body: { input: normalized } });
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
      const parsedPartial = ShoppingUpdateInputSchema.safeParse(input);
      if (!parsedPartial.success) {
        throw CliErrors.validationFailed(
          "Shopping list update failed validation.",
          zodDetails(parsedPartial.error),
        );
      }
      const normalized = normalizeShoppingPayload(
        parsedPartial.data as Record<string, unknown>,
      );
      return crud.update({
        ...ctx,
        body: { version: ctx.body?.version, input: normalized },
      });
    },

    async duplicate(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, "shopping_list", ctx.id);
      const source = record.payload as Record<string, unknown>;
      const rawTitle = String(source.title ?? "Shopping List").trim();
      const copyTitle = `${rawTitle.slice(0, 200 - " (Copy)".length).trim()} (Copy)`;
      const items = Array.isArray(source.items)
        ? source.items.map((item) => ({
            ...(item as ShoppingItemRecord),
            id: randomUUID(),
            purchased: false,
          }))
        : [];
      const candidate: Record<string, unknown> = {
        ...source,
        title: copyTitle,
        is_completed: false,
        items,
      };
      delete candidate.completed_at;
      const verified = ShoppingListSchema.safeParse(candidate);
      if (!verified.success) {
        throw CliErrors.validationFailed(
          "Duplicated shopping list failed validation.",
          zodDetails(verified.error),
        );
      }
      const now = new Date().toISOString();
      const storedPayload = stripUndefinedDeep(verified.data);
      const doc: Omit<ContentDocument, "_id"> = {
        module_type: "shopping_list",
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

    async "add-item"(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, "shopping_list", ctx.id);
      const parsed = ShoppingAddItemInputSchema.safeParse(ctx.body?.input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Shopping item failed validation.",
          zodDetails(parsed.error),
        );
      }
      const smartParsed = parsed.data.smart
        ? parseSmartEntry(parsed.data.smart)
        : undefined;
      const name = (parsed.data.name ?? smartParsed?.name ?? "").trim();
      if (!name) {
        throw CliErrors.validationFailed("Item name is required.", []);
      }
      const newItem: ShoppingItemRecord = {
        id: randomUUID(),
        name,
        quantity: parsed.data.quantity ?? smartParsed?.quantity,
        unit: parsed.data.unit ?? smartParsed?.unit,
        purchased: parsed.data.purchased,
      };
      const current = record.payload as Record<string, unknown>;
      const items = Array.isArray(current.items)
        ? [...(current.items as ShoppingItemRecord[]), newItem]
        : [newItem];
      const verified = ShoppingListSchema.safeParse({ ...current, items });
      if (!verified.success) {
        throw CliErrors.validationFailed(
          "Updated shopping list failed schema validation.",
          zodDetails(verified.error),
        );
      }
      return {
        data: await casUpdateRecord(ctx.db, record, ctx.body?.version, {
          payload: verified.data as Record<string, unknown>,
        }),
      };
    },

    async "update-item"(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, "shopping_list", ctx.id);
      const parsed = ShoppingUpdateItemInputSchema.safeParse(ctx.body?.input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Shopping item update failed validation.",
          zodDetails(parsed.error),
        );
      }
      const current = record.payload as Record<string, unknown>;
      const items = Array.isArray(current.items)
        ? [...(current.items as ShoppingItemRecord[])]
        : [];
      const idx = items.findIndex((i) => i.id === parsed.data.item_id);
      if (idx === -1) {
        throw CliErrors.recordNotFound("shopping-list", "Item not found.");
      }
      const updatedItem = { ...items[idx] };
      if (parsed.data.name !== undefined) updatedItem.name = parsed.data.name;
      if (parsed.data.quantity === null) delete updatedItem.quantity;
      else if (parsed.data.quantity !== undefined)
        updatedItem.quantity = parsed.data.quantity;
      if (parsed.data.unit === null) delete updatedItem.unit;
      else if (parsed.data.unit !== undefined)
        updatedItem.unit = parsed.data.unit;
      if (parsed.data.purchased !== undefined) {
        updatedItem.purchased = parsed.data.purchased;
      }
      items[idx] = updatedItem;

      const verified = ShoppingListSchema.safeParse({ ...current, items });
      if (!verified.success) {
        throw CliErrors.validationFailed(
          "Updated shopping list failed schema validation.",
          zodDetails(verified.error),
        );
      }
      return {
        data: await casUpdateRecord(ctx.db, record, ctx.body?.version, {
          payload: verified.data as Record<string, unknown>,
        }),
      };
    },

    async "check-item"(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, "shopping_list", ctx.id);
      const parsed = ShoppingCheckItemInputSchema.safeParse(ctx.body?.input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Check item input failed validation.",
          zodDetails(parsed.error),
        );
      }
      const current = record.payload as Record<string, unknown>;
      const items = Array.isArray(current.items)
        ? [...(current.items as ShoppingItemRecord[])]
        : [];
      const idx = items.findIndex((i) => i.id === parsed.data.item_id);
      if (idx === -1) {
        throw CliErrors.recordNotFound("shopping-list", "Item not found.");
      }
      items[idx] = {
        ...items[idx],
        purchased:
          parsed.data.purchased !== undefined
            ? parsed.data.purchased
            : !items[idx].purchased,
      };
      const verified = ShoppingListSchema.safeParse({ ...current, items });
      if (!verified.success) {
        throw CliErrors.validationFailed(
          "Updated shopping list failed schema validation.",
          zodDetails(verified.error),
        );
      }
      return {
        data: await casUpdateRecord(ctx.db, record, ctx.body?.version, {
          payload: verified.data as Record<string, unknown>,
        }),
      };
    },

    async "remove-item"(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, "shopping_list", ctx.id);
      const parsed = ShoppingRemoveItemInputSchema.safeParse(ctx.body?.input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Remove item input failed validation.",
          zodDetails(parsed.error),
        );
      }
      const current = record.payload as Record<string, unknown>;
      const items = Array.isArray(current.items)
        ? (current.items as ShoppingItemRecord[])
        : [];
      const nextItems = items.filter((i) => i.id !== parsed.data.item_id);
      if (nextItems.length === items.length) {
        throw CliErrors.recordNotFound("shopping-list", "Item not found.");
      }
      const verified = ShoppingListSchema.safeParse({
        ...current,
        items: nextItems,
      });
      if (!verified.success) {
        throw CliErrors.validationFailed(
          "Updated shopping list failed schema validation.",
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
