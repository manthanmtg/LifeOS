import { ObjectId, type Db } from "mongodb";
import { z } from "zod";
import { WishlistItemSchema, WishlistListSchema } from "@/lib/schemas";
import {
  computeWishlistMetrics,
  isActiveStatus,
} from "@/modules/wishlist/helpers";
import {
  WISHLIST_DEFAULTS,
  type WishlistItem,
  type WishlistList,
} from "@/modules/wishlist/types";
import { CliErrors, zodDetails } from "../errors";
import {
  conditionFilter,
  contentIdValid,
  decodeCursor,
  encodeCursor,
  fetchContentPage,
  filterFingerprint,
  parseLimit,
  projectRecord,
  recordVersion,
  stripUndefinedDeep,
  subdocumentVersion,
  versionFormatValid,
  type ContentRecord,
  type CursorPayload,
} from "../version";
import {
  createContentAdapter,
  parseDeclaredFilters,
  type ContentActionContext,
} from "./content";

export const WishlistListCreateInputSchema = WishlistListSchema.strict();

export const WishlistListUpdateInputSchema = WishlistListSchema.partial()
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to update.",
  );

export const WishlistEnsureInputSchema = WishlistListSchema.strict();

export const WishlistItemCreateInputSchema = WishlistItemSchema.extend({
  list_name: z.string().trim().min(1).max(120).optional(),
  create_list_if_missing: z.boolean().optional(),
}).strict();

export const WishlistItemUpdateInputSchema = WishlistItemSchema.extend({
  list_name: z.string().trim().min(1).max(120).optional(),
  create_list_if_missing: z.boolean().optional(),
})
  .partial()
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to update.",
  );

export const WishlistSummaryInputSchema = z
  .object({
    list_id: z
      .string()
      .trim()
      .regex(/^[a-f\d]{24}$/i, "Must be a valid ObjectId")
      .optional(),
  })
  .strict();

export const WishlistMarkPurchasedInputSchema = z
  .object({
    purchased_price: z
      .number()
      .nonnegative("Purchased price cannot be negative")
      .optional(),
    purchased_at: z
      .union([
        z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        z.string().datetime("Must be a valid ISO date-time"),
      ])
      .optional(),
  })
  .strict();

export const WishlistMoveInputSchema = z
  .object({
    list_id: z
      .string()
      .trim()
      .regex(/^[a-f\d]{24}$/i, "Must be a valid ObjectId")
      .nullable()
      .optional(),
    list_name: z.string().trim().min(1).max(120).optional(),
    create_list_if_missing: z.boolean().optional(),
  })
  .strict()
  .refine(
    (value) =>
      (value.list_id !== undefined) !== (value.list_name !== undefined),
    "Provide either `list_id` (or null to unassign) or `list_name`, not both.",
  );

export const WishlistSettingsInputSchema = z
  .object({
    defaultCurrency: z
      .string()
      .trim()
      .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter ISO code")
      .optional(),
    numberFormat: z.enum(["western", "indian"]).optional(),
    categories: z
      .array(z.string().trim().min(1).max(80))
      .min(1)
      .max(50)
      .optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one settings field to update.",
  );

function normalizeTitleKey(value: string): string {
  return value.trim().toLocaleLowerCase("en-US");
}

function toObjectId(rawId: unknown): ObjectId {
  if (rawId instanceof ObjectId) return rawId;
  if (
    typeof rawId === "object" &&
    rawId !== null &&
    "buffer" in rawId &&
    (rawId as { buffer: unknown }).buffer instanceof Uint8Array
  ) {
    return new ObjectId((rawId as { buffer: Uint8Array }).buffer);
  }
  return new ObjectId(String(rawId));
}

function docIdString(rawId: unknown): string {
  if (typeof rawId === "string") return rawId;
  if (rawId instanceof ObjectId) return rawId.toHexString();
  if (
    typeof rawId === "object" &&
    rawId !== null &&
    "buffer" in rawId &&
    (rawId as { buffer: unknown }).buffer instanceof Uint8Array
  ) {
    return new ObjectId((rawId as { buffer: Uint8Array }).buffer).toHexString();
  }
  return String(rawId);
}

function withNormalizedId(record: ContentRecord): ContentRecord {
  const idStr = docIdString(record._id);
  return contentIdValid(idStr)
    ? { ...record, _id: new ObjectId(idStr) }
    : record;
}

function paginateRecords(
  records: ContentRecord[],
  options: {
    resource: string;
    limit: number;
    cursor?: CursorPayload;
    fingerprint: string;
  },
) {
  const normalized = records.map(withNormalizedId);
  const sorted = [...normalized].sort((a, b) =>
    docIdString(b._id).localeCompare(docIdString(a._id)),
  );
  const afterCursor = options.cursor
    ? sorted.filter((record) => docIdString(record._id) < options.cursor!.k)
    : sorted;
  const page = afterCursor.slice(0, options.limit);
  const hasMore = afterCursor.length > options.limit;
  const nextCursor =
    hasMore && page.length > 0
      ? encodeCursor({
          v: 1,
          r: options.resource,
          k: docIdString(page[page.length - 1]._id),
          f: options.fingerprint,
        })
      : null;

  return {
    data: page.map(projectRecord),
    nextCursor,
  };
}

async function assertListExists(
  db: Db,
  listId: string,
): Promise<ContentRecord> {
  if (!contentIdValid(listId)) {
    throw CliErrors.invalidInput("list_id must be a 24-hex record id.");
  }
  const list = (await db.collection("content").findOne({
    _id: new ObjectId(listId),
    module_type: "wishlist_list",
  })) as ContentRecord | null;
  if (!list) {
    throw CliErrors.recordNotFound("wishlist", "Target wishlist not found.");
  }
  return list;
}

async function findListByTitle(
  db: Db,
  title: string,
): Promise<ContentRecord | null> {
  const key = normalizeTitleKey(title);
  const lists = (
    (await db
      .collection("content")
      .find({ module_type: "wishlist_list" })
      .sort([["_id", -1 as const]])
      .toArray()) as ContentRecord[]
  ).map(withNormalizedId);

  const matches = lists.filter(
    (doc) =>
      normalizeTitleKey(
        String((doc.payload as { title?: string }).title ?? ""),
      ) === key,
  );
  if (matches.length === 0) return null;
  // Prefer non-archived lists if duplicate titles exist.
  return (
    matches.find(
      (doc) => !(doc.payload as { is_archived?: boolean }).is_archived,
    ) ?? matches[0]
  );
}

async function resolveListTarget(
  db: Db,
  options: {
    listId?: string;
    listName?: string;
    createIfMissing?: boolean;
  },
): Promise<{ listId?: string; createdList: boolean }> {
  if (options.listId && options.listName) {
    throw CliErrors.invalidInput(
      "Provide either `list_id` or `list_name`, not both.",
    );
  }
  if (options.listId) {
    await assertListExists(db, options.listId);
    return { listId: options.listId, createdList: false };
  }
  if (!options.listName) {
    return { listId: undefined, createdList: false };
  }

  const existing = await findListByTitle(db, options.listName);
  if (existing) {
    return { listId: docIdString(existing._id), createdList: false };
  }

  if (!options.createIfMissing) {
    throw CliErrors.recordNotFound(
      "wishlist",
      `No wishlist found with title "${options.listName}".`,
      {
        hint: "Pass `create_list_if_missing: true` (or `--create-list true`) or run `lifeos run wishlist ensure` first.",
      },
    );
  }

  const listCrud = createContentAdapter({
    resource: "wishlist",
    contentType: "wishlist_list",
  });
  const created = await listCrud.create({
    db,
    query: new URLSearchParams(),
    body: { input: { title: options.listName.trim() } },
  });
  return { listId: created.data.id, createdList: true };
}

export function createWishlistAdapter() {
  const crud = createContentAdapter({
    resource: "wishlist",
    contentType: "wishlist_list",
  });

  return {
    ...crud,

    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, [
        "archived",
        "occasion",
        "currency",
        "title",
      ]);

      const extraFilter: Record<string, unknown> = {};
      if (filters.archived !== undefined) {
        if (filters.archived !== "true" && filters.archived !== "false") {
          throw CliErrors.invalidInput('archived must be "true" or "false".');
        }
        extraFilter["payload.is_archived"] = filters.archived === "true";
      }
      if (filters.occasion !== undefined) {
        extraFilter["payload.occasion"] = filters.occasion;
      }
      if (filters.currency !== undefined) {
        if (!/^[A-Z]{3}$/.test(filters.currency)) {
          throw CliErrors.invalidInput(
            "currency must be a 3-letter uppercase ISO code.",
          );
        }
        extraFilter["payload.currency"] = filters.currency;
      }

      const fingerprint = filterFingerprint(filters);
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(
            ctx.query.get("cursor") as string,
            "wishlist",
            fingerprint,
          )
        : undefined;

      if (filters.title !== undefined) {
        const needle = normalizeTitleKey(filters.title);
        const docs = (await ctx.db
          .collection("content")
          .find({ module_type: "wishlist_list", ...extraFilter })
          .toArray()) as ContentRecord[];
        const matching = docs.filter((doc) =>
          normalizeTitleKey(
            String((doc.payload as { title?: string }).title ?? ""),
          ).includes(needle),
        );
        return paginateRecords(matching, {
          resource: "wishlist",
          limit,
          cursor,
          fingerprint,
        });
      }

      const { records, nextCursor } = await fetchContentPage(ctx.db, {
        resource: "wishlist",
        moduleType: "wishlist_list",
        limit,
        cursor,
        fingerprint,
        extraFilter,
      });

      return {
        data: records.map(projectRecord),
        nextCursor,
      };
    },

    async delete(ctx: ContentActionContext) {
      const deleted = await crud.delete(ctx);
      if (ctx.id) {
        // Detach items from the deleted list so wishes remain accessible under All Wishes.
        const items = (await ctx.db
          .collection("content")
          .find({
            module_type: "wishlist_item",
            "payload.list_id": ctx.id,
          })
          .toArray()) as ContentRecord[];
        const now = new Date().toISOString();
        for (const item of items) {
          const restPayload = { ...(item.payload as Record<string, unknown>) };
          delete restPayload.list_id;
          await ctx.db.collection("content").findOneAndUpdate(
            { _id: toObjectId(item._id) },
            {
              $set: {
                payload: stripUndefinedDeep(restPayload),
                updated_at: now,
              },
            },
          );
        }
      }
      return deleted;
    },

    async ensure(ctx: ContentActionContext) {
      const parsed = WishlistEnsureInputSchema.safeParse(ctx.body?.input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Wishlist input failed schema validation.",
          zodDetails(parsed.error),
        );
      }
      const existing = await findListByTitle(ctx.db, parsed.data.title);
      if (existing) {
        return {
          data: {
            created: false,
            list: projectRecord(existing),
          },
        };
      }
      const created = await crud.create({
        ...ctx,
        body: { input: parsed.data },
      });
      return {
        data: {
          created: true,
          list: created.data,
        },
        status: 201,
      };
    },

    async "get-with-items"(ctx: ContentActionContext) {
      const listRes = await crud.get(ctx);
      const itemDocs = (
        (await ctx.db
          .collection("content")
          .find({
            module_type: "wishlist_item",
            "payload.list_id": listRes.data.id,
          })
          .sort([["_id", -1 as const]])
          .toArray()) as ContentRecord[]
      ).map(withNormalizedId);

      const items: WishlistItem[] = itemDocs.map((doc) => ({
        _id: String(doc._id),
        created_at: doc.created_at,
        updated_at: doc.updated_at,
        payload: doc.payload as WishlistItem["payload"],
      }));
      const metrics = computeWishlistMetrics(items);
      const listPayload = listRes.data.payload as WishlistList["payload"];

      let budgetSummary: {
        budget: number;
        currency: string;
        estimated: number;
        remaining: number;
      } | null = null;
      if (typeof listPayload.budget === "number") {
        const currency = listPayload.currency || "USD";
        const estimated = metrics.totalsByCurrency[currency] ?? 0;
        budgetSummary = {
          budget: listPayload.budget,
          currency,
          estimated,
          remaining: listPayload.budget - estimated,
        };
      }

      return {
        data: {
          list: listRes.data,
          items: itemDocs.map(projectRecord),
          summary: {
            ...metrics,
            budgetSummary,
          },
        },
      };
    },

    async summary(ctx: ContentActionContext) {
      const parsed = WishlistSummaryInputSchema.safeParse(
        ctx.body?.input ?? {},
      );
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Summary input failed validation.",
          zodDetails(parsed.error),
        );
      }

      const listId = parsed.data.list_id;
      let targetList: WishlistList | null = null;
      if (listId) {
        const listDoc = await assertListExists(ctx.db, listId);
        targetList = {
          _id: String(listDoc._id),
          created_at: listDoc.created_at,
          updated_at: listDoc.updated_at,
          payload: listDoc.payload as WishlistList["payload"],
        };
      }

      const listDocs = (await ctx.db
        .collection("content")
        .find({ module_type: "wishlist_list" })
        .toArray()) as ContentRecord[];

      const itemQuery: Record<string, unknown> = {
        module_type: "wishlist_item",
      };
      if (listId) {
        itemQuery["payload.list_id"] = listId;
      }
      const itemDocs = (await ctx.db
        .collection("content")
        .find(itemQuery)
        .toArray()) as ContentRecord[];

      const items: WishlistItem[] = itemDocs.map((doc) => ({
        _id: String(doc._id),
        created_at: doc.created_at,
        updated_at: doc.updated_at,
        payload: doc.payload as WishlistItem["payload"],
      }));

      const metrics = computeWishlistMetrics(items);
      const activeLists = listDocs.filter(
        (doc) => !(doc.payload as WishlistList["payload"]).is_archived,
      );

      let budgetSummary: {
        budget: number;
        currency: string;
        estimated: number;
        remaining: number;
      } | null = null;
      if (targetList && typeof targetList.payload.budget === "number") {
        const currency = targetList.payload.currency || "USD";
        const estimated = metrics.totalsByCurrency[currency] ?? 0;
        budgetSummary = {
          budget: targetList.payload.budget,
          currency,
          estimated,
          remaining: targetList.payload.budget - estimated,
        };
      }

      const topActive = items
        .filter((item) => isActiveStatus(item.payload.status))
        .slice(0, 5)
        .map((item) => ({
          id: item._id,
          title: item.payload.title,
          priority: item.payload.priority,
          status: item.payload.status,
          price: item.payload.price ?? null,
          currency: item.payload.currency,
        }));

      return {
        data: {
          scope: listId
            ? { list_id: listId, title: targetList?.payload.title }
            : "all",
          listCount: activeLists.length,
          archivedListCount: listDocs.length - activeLists.length,
          ...metrics,
          budgetSummary,
          topActive,
        },
      };
    },

    async "settings-get"(ctx: ContentActionContext) {
      const doc = await ctx.db
        .collection<{
          _id: string;
          wishlistSettings?: Record<string, unknown>;
        }>("system")
        .findOne({ _id: "global" });
      const raw = doc?.wishlistSettings;
      return {
        data: {
          version: subdocumentVersion(raw),
          settings: { ...WISHLIST_DEFAULTS, ...raw },
        },
      };
    },

    async "settings-update"(ctx: ContentActionContext) {
      if (!versionFormatValid(ctx.body?.version)) {
        throw CliErrors.invalidInput(
          "An observed `version` token is required for updates.",
        );
      }
      const parsed = WishlistSettingsInputSchema.safeParse(ctx.body?.input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Settings update failed validation.",
          zodDetails(parsed.error),
        );
      }
      const collection = ctx.db.collection<{
        _id: string;
        wishlistSettings?: Record<string, unknown>;
      }>("system");
      const doc = await collection.findOne({ _id: "global" });
      const raw = doc?.wishlistSettings;
      if (subdocumentVersion(raw) !== ctx.body?.version) {
        throw CliErrors.conflict(
          "Settings changed; read them again and retry.",
        );
      }
      const settings = { ...WISHLIST_DEFAULTS, ...raw, ...parsed.data };
      const updated = await collection.findOneAndUpdate(
        { _id: "global", wishlistSettings: raw },
        { $set: { wishlistSettings: settings } },
        { returnDocument: "after" },
      );
      if (!updated) {
        throw CliErrors.conflict(
          "Settings changed; read them again and retry.",
        );
      }
      return { data: { version: subdocumentVersion(settings), settings } };
    },
  };
}

export function createWishlistItemAdapter() {
  const crud = createContentAdapter({
    resource: "wishlist.items",
    contentType: "wishlist_item",
  });

  return {
    ...crud,

    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, [
        "list_id",
        "list",
        "status",
        "priority",
        "category",
        "currency",
        "recipient",
        "store",
        "search",
      ]);

      if (filters.list_id !== undefined && filters.list !== undefined) {
        throw CliErrors.invalidInput(
          "Use either `list_id` or `list`, not both.",
        );
      }

      const fingerprint = filterFingerprint(filters);
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(
            ctx.query.get("cursor") as string,
            "wishlist.items",
            fingerprint,
          )
        : undefined;

      const extraFilter: Record<string, unknown> = {};
      let filterUnassigned = false;

      if (filters.list_id !== undefined) {
        if (filters.list_id === "unassigned") {
          filterUnassigned = true;
        } else {
          if (!contentIdValid(filters.list_id)) {
            throw CliErrors.invalidInput(
              'list_id must be a 24-hex record id or "unassigned".',
            );
          }
          extraFilter["payload.list_id"] = filters.list_id;
        }
      }

      if (filters.list !== undefined) {
        if (normalizeTitleKey(filters.list) === "unassigned") {
          filterUnassigned = true;
        } else {
          const matchedList = await findListByTitle(ctx.db, filters.list);
          if (!matchedList) {
            return { data: [], nextCursor: null };
          }
          extraFilter["payload.list_id"] = docIdString(matchedList._id);
        }
      }

      if (filters.status !== undefined) {
        if (!["wanted", "purchased", "archived"].includes(filters.status)) {
          throw CliErrors.invalidInput(
            'status must be "wanted", "purchased", or "archived".',
          );
        }
        extraFilter["payload.status"] = filters.status;
      }
      if (filters.priority !== undefined) {
        if (
          !["low", "medium", "high", "must_have"].includes(filters.priority)
        ) {
          throw CliErrors.invalidInput(
            'priority must be "low", "medium", "high", or "must_have".',
          );
        }
        extraFilter["payload.priority"] = filters.priority;
      }
      if (filters.category !== undefined) {
        extraFilter["payload.category"] = filters.category;
      }
      if (filters.currency !== undefined) {
        if (!/^[A-Z]{3}$/.test(filters.currency)) {
          throw CliErrors.invalidInput(
            "currency must be a 3-letter uppercase ISO code.",
          );
        }
        extraFilter["payload.currency"] = filters.currency;
      }
      if (filters.recipient !== undefined) {
        extraFilter["payload.recipient"] = filters.recipient;
      }
      if (filters.store !== undefined) {
        extraFilter["payload.store"] = filters.store;
      }

      if (filterUnassigned || filters.search !== undefined) {
        const docs = (await ctx.db
          .collection("content")
          .find({ module_type: "wishlist_item", ...extraFilter })
          .toArray()) as ContentRecord[];
        const needle = filters.search
          ? normalizeTitleKey(filters.search)
          : null;
        const filtered = docs.filter((doc) => {
          const p = doc.payload as WishlistItem["payload"];
          if (filterUnassigned && p.list_id) return false;
          if (needle) {
            const haystack = [
              p.title,
              p.category,
              p.store ?? "",
              p.recipient ?? "",
              p.notes ?? "",
              ...(p.tags ?? []),
            ]
              .join(" ")
              .toLocaleLowerCase("en-US");
            if (!haystack.includes(needle)) return false;
          }
          return true;
        });

        return paginateRecords(filtered, {
          resource: "wishlist.items",
          limit,
          cursor,
          fingerprint,
        });
      }

      const { records, nextCursor } = await fetchContentPage(ctx.db, {
        resource: "wishlist.items",
        moduleType: "wishlist_item",
        limit,
        cursor,
        fingerprint,
        extraFilter,
      });

      return {
        data: records.map(projectRecord),
        nextCursor,
      };
    },

    async create(ctx: ContentActionContext) {
      const parsed = WishlistItemCreateInputSchema.safeParse(ctx.body?.input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Payload failed schema validation.",
          zodDetails(parsed.error),
        );
      }

      const { list_name, create_list_if_missing, ...itemFields } = parsed.data;
      const { listId } = await resolveListTarget(ctx.db, {
        listId: itemFields.list_id,
        listName: list_name,
        createIfMissing: create_list_if_missing,
      });

      const cleanInput: Record<string, unknown> = { ...itemFields };
      if (listId) {
        cleanInput.list_id = listId;
      } else {
        delete cleanInput.list_id;
      }

      return crud.create({
        ...ctx,
        body: { input: cleanInput },
      });
    },

    async update(ctx: ContentActionContext) {
      const parsed = WishlistItemUpdateInputSchema.safeParse(ctx.body?.input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Payload failed schema validation.",
          zodDetails(parsed.error),
        );
      }

      const { list_name, create_list_if_missing, ...itemFields } = parsed.data;
      const { listId } = await resolveListTarget(ctx.db, {
        listId: itemFields.list_id,
        listName: list_name,
        createIfMissing: create_list_if_missing,
      });

      const cleanInput: Record<string, unknown> = { ...itemFields };
      if (listId) {
        cleanInput.list_id = listId;
      }

      return crud.update({
        ...ctx,
        body: { ...ctx.body, input: cleanInput },
      });
    },

    async "mark-purchased"(ctx: ContentActionContext) {
      const parsed = WishlistMarkPurchasedInputSchema.safeParse(
        ctx.body?.input ?? {},
      );
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Purchase details failed validation.",
          zodDetails(parsed.error),
        );
      }

      const updateInput: Record<string, unknown> = {
        status: "purchased",
        purchased_at: parsed.data.purchased_at ?? new Date().toISOString(),
      };
      if (parsed.data.purchased_price !== undefined) {
        updateInput.purchased_price = parsed.data.purchased_price;
      }

      return crud.update({
        ...ctx,
        body: {
          version: ctx.body?.version,
          input: updateInput,
        },
      });
    },

    async move(ctx: ContentActionContext) {
      if (!ctx.id || !contentIdValid(ctx.id)) {
        throw CliErrors.invalidInput("A 24-hex record id is required.");
      }
      if (!versionFormatValid(ctx.body?.version)) {
        throw CliErrors.invalidInput(
          "An observed `version` token is required for updates.",
        );
      }
      const parsed = WishlistMoveInputSchema.safeParse(ctx.body?.input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Move target failed validation.",
          zodDetails(parsed.error),
        );
      }

      if (parsed.data.list_id === null) {
        // Unassign list_id cleanly while preserving optimistic concurrency.
        const record = (await ctx.db.collection("content").findOne({
          _id: new ObjectId(ctx.id),
          module_type: "wishlist_item",
        })) as ContentRecord | null;
        if (!record) {
          throw CliErrors.recordNotFound("content", "Record not found.");
        }
        if (recordVersion(record) !== ctx.body?.version) {
          throw CliErrors.conflict(
            "The record changed since it was observed. Get the current record and retry.",
          );
        }

        const nextPayload = { ...(record.payload as Record<string, unknown>) };
        delete nextPayload.list_id;
        const storedPayload = stripUndefinedDeep(nextPayload);
        const now = new Date().toISOString();

        const updated = await ctx.db.collection("content").findOneAndUpdate(
          conditionFilter(record),
          {
            $set: {
              payload: storedPayload,
              updated_at: now,
            },
          },
          { returnDocument: "after" },
        );
        if (!updated) {
          throw CliErrors.conflict(
            "The record changed since it was observed. Get the current record and retry.",
          );
        }

        return { data: projectRecord(updated as ContentRecord) };
      }

      const { listId } = await resolveListTarget(ctx.db, {
        listId: parsed.data.list_id ?? undefined,
        listName: parsed.data.list_name,
        createIfMissing: parsed.data.create_list_if_missing,
      });

      return crud.update({
        ...ctx,
        body: {
          version: ctx.body?.version,
          input: { list_id: listId },
        },
      });
    },
  };
}
