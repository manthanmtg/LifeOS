/**
 * Bills CLI adapter (`bill` and child resource `bills.folders` -> `bill_folder`).
 */

import { ObjectId, type Db } from "mongodb";
import { z } from "zod";
import { BillFolderSchema, BillSchema } from "@/lib/schemas";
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
  versionFormatValid,
  type ContentRecord,
} from "../version";
import {
  casUpdateRecord,
  CliDateInputSchema,
  createContentAdapter,
  docIdString,
  hasMatchingTag,
  loadTypedRecord,
  matchesSearchFields,
  normalizeCliDate,
  paginateFilteredRecords,
  parseDeclaredFilters,
  PROTECTED_RECORD_FIELDS,
  withNormalizedId,
  type ContentActionContext,
} from "./content";

export const BillCreateInputSchema = BillSchema.extend({
  bill_date: CliDateInputSchema,
}).strict();

export const BillUpdateInputSchema = BillCreateInputSchema.partial()
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to update.",
  );

export const BillMoveInputSchema = z
  .object({
    folder_id: z
      .string()
      .trim()
      .regex(/^[a-f\d]{24}$/i, "Must be a valid ObjectId")
      .nullable(),
  })
  .strict();

export const BillFolderCreateInputSchema = BillFolderSchema.strict();

export const BillFolderUpdateInputSchema = BillFolderSchema.partial()
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to update.",
  );

export const BillFolderMoveInputSchema = z
  .object({
    parent_id: z
      .string()
      .trim()
      .regex(/^[a-f\d]{24}$/i, "Must be a valid ObjectId")
      .nullable(),
  })
  .strict();

function trimBillForList(record: ContentRecord) {
  const projected = projectRecord(withNormalizedId(record));
  const payload = { ...(projected.payload as Record<string, unknown>) };
  if (Array.isArray(payload.attachments)) {
    payload.attachments = payload.attachments.map((att) => {
      if (!att || typeof att !== "object") return att;
      const copy = { ...(att as Record<string, unknown>) };
      delete copy.data;
      return copy;
    });
  }
  return { ...projected, payload };
}

async function assertFolderExists(db: Db, folderId: string) {
  if (!contentIdValid(folderId)) {
    throw CliErrors.invalidInput("folder_id must be a 24-hex ObjectId.");
  }
  const folder = await db.collection("content").findOne({
    _id: new ObjectId(folderId),
    module_type: "bill_folder",
  });
  if (!folder) {
    throw CliErrors.recordNotFound("bills.folders", "Bill folder not found.");
  }
}

export function createBillsAdapter() {
  const crud = createContentAdapter({
    resource: "bills",
    contentType: "bill",
  });

  return {
    ...crud,
    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, [
        "folder_id",
        "tag",
        "from",
        "to",
        "search",
      ]);
      if (
        filters.folder_id &&
        filters.folder_id !== "unfiled" &&
        !contentIdValid(filters.folder_id)
      ) {
        throw CliErrors.invalidInput(
          'folder_id must be a 24-hex ObjectId or "unfiled".',
        );
      }
      const fromBound = filters.from
        ? normalizeCliDate(filters.from, "start")
        : undefined;
      const toBound = filters.to
        ? normalizeCliDate(filters.to, "end")
        : undefined;
      if (fromBound && toBound && fromBound > toBound) {
        throw CliErrors.invalidInput(
          "The from date must not be after the to date.",
        );
      }

      const fingerprint = filterFingerprint(filters);
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(ctx.query.get("cursor") as string, "bills", fingerprint)
        : undefined;

      const extraFilter: Record<string, unknown> = {};
      if (filters.folder_id === "unfiled") {
        extraFilter["payload.folder_id"] = { $exists: false };
      } else if (filters.folder_id) {
        extraFilter["payload.folder_id"] = filters.folder_id;
      }
      if (fromBound || toBound) {
        const range: Record<string, string> = {};
        if (fromBound) range.$gte = fromBound;
        if (toBound) range.$lte = toBound;
        extraFilter["payload.bill_date"] = range;
      }

      if (!filters.tag && !filters.search) {
        const { records, nextCursor } = await fetchContentPage(ctx.db, {
          resource: "bills",
          moduleType: "bill",
          limit,
          cursor,
          fingerprint,
          extraFilter,
        });
        return { data: records.map(trimBillForList), nextCursor };
      }

      const all = (await ctx.db
        .collection<ContentRecord>("content")
        .find({ module_type: "bill", ...extraFilter })
        .toArray()) as ContentRecord[];
      const matched = all.filter((record) => {
        const p = (record.payload ?? {}) as Record<string, unknown>;
        if (!hasMatchingTag(p.tags, filters.tag)) return false;
        const tags = Array.isArray(p.tags) ? (p.tags as unknown[]) : [];
        return matchesSearchFields(
          [p.name, p.description, p.notes, ...tags],
          filters.search,
        );
      });
      return paginateFilteredRecords(matched, {
        resource: "bills",
        limit,
        cursor,
        fingerprint,
        project: trimBillForList,
      });
    },

    async create(ctx: ContentActionContext) {
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw CliErrors.invalidInput(
          "A JSON body with an `input` object is required.",
        );
      }
      const parsedInput = BillCreateInputSchema.safeParse(input);
      if (!parsedInput.success) {
        throw CliErrors.validationFailed(
          "Bill failed validation.",
          zodDetails(parsedInput.error),
        );
      }
      if (parsedInput.data.folder_id) {
        await assertFolderExists(ctx.db, parsedInput.data.folder_id);
      }
      const next = {
        ...parsedInput.data,
        bill_date: normalizeCliDate(parsedInput.data.bill_date, "start"),
      };
      return crud.create({
        ...ctx,
        body: { input: next as Record<string, unknown> },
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
      const parsedPartial = BillUpdateInputSchema.safeParse(input);
      if (!parsedPartial.success) {
        throw CliErrors.validationFailed(
          "Bill update failed validation.",
          zodDetails(parsedPartial.error),
        );
      }
      if (parsedPartial.data.folder_id) {
        await assertFolderExists(ctx.db, parsedPartial.data.folder_id);
      }
      const next: Record<string, unknown> = { ...parsedPartial.data };
      if (typeof next.bill_date === "string") {
        next.bill_date = normalizeCliDate(next.bill_date, "start");
      }
      return crud.update({
        ...ctx,
        body: { version: ctx.body?.version, input: next },
      });
    },

    async move(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, "bill", ctx.id);
      const parsed = BillMoveInputSchema.safeParse(ctx.body?.input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Move bill input failed validation.",
          zodDetails(parsed.error),
        );
      }
      if (parsed.data.folder_id) {
        await assertFolderExists(ctx.db, parsed.data.folder_id);
      }
      const nextPayload = { ...(record.payload as Record<string, unknown>) };
      if (parsed.data.folder_id === null) delete nextPayload.folder_id;
      else nextPayload.folder_id = parsed.data.folder_id;

      const verified = BillSchema.safeParse(nextPayload);
      if (!verified.success) {
        throw CliErrors.validationFailed(
          "Moved bill failed schema validation.",
          zodDetails(verified.error),
        );
      }
      return {
        data: await casUpdateRecord(ctx.db, record, ctx.body?.version, {
          payload: verified.data as Record<string, unknown>,
        }),
      };
    },

    async folders(ctx: ContentActionContext) {
      const folders = (await ctx.db
        .collection<ContentRecord>("content")
        .find({ module_type: "bill_folder" })
        .toArray()) as ContentRecord[];
      const bills = (await ctx.db
        .collection<ContentRecord>("content")
        .find({ module_type: "bill" })
        .toArray()) as ContentRecord[];
      const billCounts = new Map<string, number>();
      for (const b of bills) {
        const fid = (b.payload as { folder_id?: string }).folder_id;
        if (fid) billCounts.set(fid, (billCounts.get(fid) ?? 0) + 1);
      }
      return {
        data: folders.map((f) => ({
          ...projectRecord(withNormalizedId(f)),
          billCount: billCounts.get(docIdString(f._id)) ?? 0,
        })),
      };
    },
  };
}

export function createBillFoldersAdapter() {
  const crud = createContentAdapter({
    resource: "bills.folders",
    contentType: "bill_folder",
  });

  return {
    ...crud,
    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, ["parent_id", "search"]);
      if (
        filters.parent_id &&
        filters.parent_id !== "root" &&
        !contentIdValid(filters.parent_id)
      ) {
        throw CliErrors.invalidInput(
          'parent_id must be a 24-hex ObjectId or "root".',
        );
      }
      const fingerprint = filterFingerprint(filters);
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(
            ctx.query.get("cursor") as string,
            "bills.folders",
            fingerprint,
          )
        : undefined;
      const extraFilter: Record<string, unknown> = {};
      if (filters.parent_id === "root") {
        extraFilter["payload.parent_id"] = { $exists: false };
      } else if (filters.parent_id) {
        extraFilter["payload.parent_id"] = filters.parent_id;
      }
      if (!filters.search) {
        const { records, nextCursor } = await fetchContentPage(ctx.db, {
          resource: "bills.folders",
          moduleType: "bill_folder",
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
        .find({ module_type: "bill_folder", ...extraFilter })
        .toArray()) as ContentRecord[];
      const matched = all.filter((record) =>
        matchesSearchFields(
          [(record.payload as { name?: unknown }).name],
          filters.search,
        ),
      );
      return paginateFilteredRecords(matched, {
        resource: "bills.folders",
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
      const parsed = BillFolderCreateInputSchema.safeParse(input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Bill folder failed validation.",
          zodDetails(parsed.error),
        );
      }
      if (parsed.data.parent_id) {
        await assertFolderExists(ctx.db, parsed.data.parent_id);
      }
      return crud.create(ctx);
    },

    async delete(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, "bill_folder", ctx.id);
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

      const allFolders = (await ctx.db
        .collection<ContentRecord>("content")
        .find({ module_type: "bill_folder" })
        .toArray()) as ContentRecord[];
      const toRemove = new Set<string>([ctx.id!]);
      let changed = true;
      while (changed) {
        changed = false;
        for (const f of allFolders) {
          const fid = docIdString(f._id);
          const pid = (f.payload as { parent_id?: string }).parent_id;
          if (pid && toRemove.has(pid) && !toRemove.has(fid)) {
            toRemove.add(fid);
            changed = true;
          }
        }
      }

      const deleted = await ctx.db
        .collection("content")
        .findOneAndDelete(conditionFilter(record));
      if (!deleted) {
        throw CliErrors.conflict(
          "The record changed since it was observed. Get the current record and retry.",
        );
      }

      const descendantIds = [...toRemove].filter((id) => id !== ctx.id);
      if (descendantIds.length > 0) {
        await ctx.db.collection("content").deleteMany({
          module_type: "bill_folder",
          _id: { $in: descendantIds.map((id) => new ObjectId(id)) },
        });
      }

      const bills = (await ctx.db
        .collection<ContentRecord>("content")
        .find({ module_type: "bill" })
        .toArray()) as ContentRecord[];
      const now = new Date().toISOString();
      for (const b of bills) {
        const bp = { ...(b.payload as Record<string, unknown>) };
        if (typeof bp.folder_id === "string" && toRemove.has(bp.folder_id)) {
          delete bp.folder_id;
          await ctx.db
            .collection("content")
            .findOneAndUpdate(
              conditionFilter(b),
              { $set: { updated_at: now, payload: bp } },
              { returnDocument: "after" },
            );
        }
      }

      return {
        data: { id: ctx.id, deleted: true, unfiledFolderIds: [...toRemove] },
      };
    },

    async move(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, "bill_folder", ctx.id);
      const parsed = BillFolderMoveInputSchema.safeParse(ctx.body?.input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Move folder input failed validation.",
          zodDetails(parsed.error),
        );
      }
      const nextParent = parsed.data.parent_id;
      if (nextParent === ctx.id) {
        throw CliErrors.invalidInput("A folder cannot be its own parent.");
      }
      if (nextParent) {
        await assertFolderExists(ctx.db, nextParent);
        const allFolders = (await ctx.db
          .collection<ContentRecord>("content")
          .find({ module_type: "bill_folder" })
          .toArray()) as ContentRecord[];
        const parentMap = new Map(
          allFolders.map((f) => [
            docIdString(f._id),
            (f.payload as { parent_id?: string }).parent_id,
          ]),
        );
        let cursor: string | undefined = nextParent;
        while (cursor) {
          if (cursor === ctx.id) {
            throw CliErrors.conflict(
              "Moving a folder into one of its descendants creates a cycle.",
            );
          }
          cursor = parentMap.get(cursor);
        }
      }

      const nextPayload = { ...(record.payload as Record<string, unknown>) };
      if (nextParent === null) delete nextPayload.parent_id;
      else nextPayload.parent_id = nextParent;

      const verified = BillFolderSchema.safeParse(nextPayload);
      if (!verified.success) {
        throw CliErrors.validationFailed(
          "Moved folder failed schema validation.",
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
