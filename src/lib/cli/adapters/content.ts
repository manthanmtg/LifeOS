import { isBlogSlugConflict } from "@/lib/blog-publication";
/**
 * Generic content adapter for schema-backed CLI resources (wave B).
 *
 * Ordinary record access against the shared `content` collection with
 * explicit module types and field allowlists. The browser keeps its own
 * cookie-checked handlers; this adapter is reached only through the guarded
 * CLI dispatcher, which enforces authentication, module enablement and token
 * mode before any handler runs.
 */

import { ObjectId, type Db } from "mongodb";
import { z, type ZodTypeAny } from "zod";
import { CropPeriodConflict, writeCropHistory } from "@/lib/crop-history-locks";
import { SchemaRegistry } from "@/lib/schemas";
import type { ContentDocument } from "@/lib/types";
import { CliErrors, zodDetails } from "@/lib/cli/errors";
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
  versionFormatValid,
  type ContentRecord,
  type CursorPayload,
} from "@/lib/cli/version";

/** Fields never writable through ordinary CLI record access. */
export const PROTECTED_RECORD_FIELDS = new Set([
  "module_type",
  "is_public",
  "created_at",
  "updated_at",
  "_id",
]);

export interface ContentAdapterConfig {
  /** CLI resource name (used in cursors and errors). */
  resource: string;
  /** Mongo module_type discriminator. */
  contentType: string;
  publicOnCreate?: boolean;
}

export interface ContentActionContext {
  db: Db;
  /** Query parameters for GET actions. */
  query: URLSearchParams;
  /** POST body: `{ input?: object; version?: string }`. */
  body: { input?: Record<string, unknown>; version?: string } | null;
  id?: string;
}

async function writeContent<T>(
  ctx: ContentActionContext,
  config: ContentAdapterConfig,
  payloads: unknown[],
  write: () => Promise<T>,
) {
  try {
    return await writeCropHistory(ctx.db, config.contentType, payloads, write);
  } catch (error) {
    if (config.contentType === "blog_post" && isBlogSlugConflict(error))
      throw CliErrors.conflict(
        "A Blog post already uses this slug. Choose another slug.",
      );
    if (error instanceof CropPeriodConflict)
      throw CliErrors.conflict(error.message);
    throw error;
  }
}

function getSchema(config: ContentAdapterConfig): ZodTypeAny {
  const schema = SchemaRegistry[config.contentType];
  if (!schema) {
    throw CliErrors.internalError(
      `No schema registered for ${config.contentType}.`,
    );
  }
  return schema;
}

const CALENDAR_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Schema for CLI date inputs: `YYYY-MM-DD` or ISO datetime with offset. */
export const CliDateInputSchema = z
  .string()
  .trim()
  .refine((value) => {
    if (CALENDAR_DATE_RE.test(value)) {
      const probe = new Date(`${value}T00:00:00.000Z`);
      return (
        !Number.isNaN(probe.getTime()) &&
        probe.toISOString().slice(0, 10) === value
      );
    }
    return (
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value) &&
      /Z$|[+-]\d{2}:\d{2}$/.test(value) &&
      !Number.isNaN(new Date(value).getTime())
    );
  }, "Use YYYY-MM-DD or an ISO datetime with an offset.");

/** Normalize a CLI date (`YYYY-MM-DD` or ISO datetime with offset) to UTC ISO. */
export function normalizeCliDate(
  value: string,
  edge: "start" | "end" = "start",
): string {
  const trimmed = value.trim();
  if (CALENDAR_DATE_RE.test(trimmed)) {
    const probe = new Date(`${trimmed}T00:00:00.000Z`);
    if (
      Number.isNaN(probe.getTime()) ||
      probe.toISOString().slice(0, 10) !== trimmed
    ) {
      throw CliErrors.invalidInput(`"${value}" is not a real calendar date.`);
    }
    return edge === "end"
      ? `${trimmed}T23:59:59.999Z`
      : `${trimmed}T00:00:00.000Z`;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime()) || !/Z$|[+-]\d{2}:\d{2}$/.test(trimmed)) {
    throw CliErrors.invalidInput(
      `"${value}" must be YYYY-MM-DD or an ISO datetime with an offset.`,
    );
  }
  return parsed.toISOString();
}

/** Parse a boolean query filter (`true` / `false`). */
export function parseBooleanFilter(
  name: string,
  raw: string | undefined,
): boolean | undefined {
  if (raw === undefined) return undefined;
  const normalized = raw.trim().toLowerCase();
  if (normalized === "true") return true;
  if (normalized === "false") return false;
  throw CliErrors.invalidInput(`${name} must be true or false.`);
}

/** Parse a declared enum filter value or throw INVALID_INPUT. */
export function parseEnumFilter<T extends string>(
  name: string,
  raw: string | undefined,
  allowed: readonly T[],
): T | undefined {
  if (raw === undefined) return undefined;
  if (!allowed.includes(raw as T)) {
    throw CliErrors.invalidInput(
      `${name} must be one of: ${allowed.join(", ")}.`,
    );
  }
  return raw as T;
}

export function docIdString(rawId: unknown): string {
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

export function withNormalizedId(record: ContentRecord): ContentRecord {
  const idStr = docIdString(record._id);
  return contentIdValid(idStr)
    ? { ...record, _id: new ObjectId(idStr) }
    : record;
}

/** Keyset-paginate pre-filtered records in descending `_id` order. */
export function paginateFilteredRecords(
  records: ContentRecord[],
  options: {
    resource: string;
    limit: number;
    cursor?: CursorPayload;
    fingerprint: string;
    project?: (record: ContentRecord) => ReturnType<typeof projectRecord>;
  },
) {
  const sorted = [...records]
    .map(withNormalizedId)
    .sort((a, b) => docIdString(b._id).localeCompare(docIdString(a._id)));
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
  const projector = options.project ?? projectRecord;
  return {
    data: page.map(projector),
    nextCursor,
  };
}

/** Check whether any string field or tag matches a case-insensitive substring. */
export function matchesSearchFields(
  fields: unknown[],
  needle: string | undefined,
): boolean {
  if (!needle) return true;
  const normalized = needle.trim().toLocaleLowerCase("en-US");
  if (!normalized) return true;
  return fields.some(
    (field) =>
      typeof field === "string" &&
      field.toLocaleLowerCase("en-US").includes(normalized),
  );
}

/** Check whether a tags array contains an exact case-insensitive tag match. */
export function hasMatchingTag(
  tags: unknown,
  needle: string | undefined,
): boolean {
  if (!needle) return true;
  if (!Array.isArray(tags)) return false;
  const normalized = needle.trim().toLocaleLowerCase("en-US");
  return tags.some(
    (tag) =>
      typeof tag === "string" && tag.toLocaleLowerCase("en-US") === normalized,
  );
}

/** Validate declared list filters against the resource's filter table. */
export function parseDeclaredFilters(
  query: URLSearchParams,
  allowed: string[],
): Record<string, string> {
  const filters: Record<string, string> = {};
  for (const key of allowed) {
    const value = query.get(key);
    if (value !== null && value !== "") {
      filters[key] = value;
    }
  }
  const unknown = [...query.keys()].filter(
    (key) =>
      !allowed.includes(key) &&
      !["id", "parentId", "cursor", "limit"].includes(key),
  );
  if (unknown.length > 0) {
    throw CliErrors.invalidInput(
      `Unknown filter parameter(s): ${unknown.join(", ")}.`,
      { details: { allowedFilters: allowed } },
    );
  }
  return filters;
}

/** Load a single content record scoped to `moduleType` or throw 404. */
export async function loadTypedRecord(
  db: Db,
  moduleType: string,
  id: string | undefined,
): Promise<ContentRecord> {
  if (!id || !contentIdValid(id)) {
    throw CliErrors.invalidInput("A 24-hex record id is required.");
  }
  const record = await db
    .collection("content")
    .findOne({ _id: new ObjectId(id), module_type: moduleType });
  return requireRecord(record as ContentRecord | null);
}

/** Verify submitted `version` token and execute a CAS update on `content`. */
export async function casUpdateRecord(
  db: Db,
  record: ContentRecord,
  submittedVersion: string | undefined,
  update: {
    payload: Record<string, unknown>;
    is_public?: boolean;
  },
) {
  if (!versionFormatValid(submittedVersion)) {
    throw CliErrors.invalidInput(
      "An observed `version` token is required for updates.",
    );
  }
  if (recordVersion(record) !== submittedVersion) {
    throw CliErrors.conflict(
      "The record changed since it was observed. Get the current record and retry.",
    );
  }
  const now = new Date().toISOString();
  const $set: Record<string, unknown> = {
    updated_at: now,
    payload: stripUndefinedDeep(update.payload),
  };
  if (update.is_public !== undefined) {
    $set.is_public = update.is_public;
  }
  const updated = await db
    .collection("content")
    .findOneAndUpdate(
      conditionFilter(record),
      { $set },
      { returnDocument: "after" },
    );
  if (!updated) {
    throw CliErrors.conflict(
      "The record changed since it was observed. Get the current record and retry.",
    );
  }
  return projectRecord(updated as ContentRecord);
}

async function loadRecord(db: Db, config: ContentAdapterConfig, id: string) {
  const collection = db.collection("content");
  const { ObjectId } = await import("mongodb");
  const record = await collection.findOne({
    _id: new ObjectId(id),
    module_type: config.contentType,
  });
  return record as ContentRecord | null;
}

function requireRecord<T>(record: T | null, resource = "content"): T {
  if (!record) {
    // Same response for wrong module, missing parent or missing id.
    throw CliErrors.recordNotFound(resource, "Record not found.");
  }
  return record;
}

export function createContentAdapter(config: ContentAdapterConfig) {
  const schema = getSchema(config);

  return {
    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, []);
      const fingerprint = filterFingerprint(filters);
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(
            ctx.query.get("cursor") as string,
            config.resource,
            fingerprint,
          )
        : undefined;
      const { records, nextCursor } = await fetchContentPage(ctx.db, {
        resource: config.resource,
        moduleType: config.contentType,
        limit,
        cursor,
        fingerprint,
      });
      return {
        data: records.map((record) => {
          const projected = projectRecord(record);
          if (config.resource !== "health") return projected;
          const payload = record.payload as Record<string, unknown>;
          return {
            ...projected,
            payload: { name: payload.name, type: payload.type },
          };
        }),
        nextCursor,
      };
    },

    async get(ctx: ContentActionContext) {
      if (!ctx.id || !contentIdValid(ctx.id)) {
        throw CliErrors.invalidInput("A 24-hex record id is required.");
      }
      const record = requireRecord(
        await loadRecord(ctx.db, config, ctx.id),
        config.resource,
      );
      return { data: projectRecord(record) };
    },

    async create(ctx: ContentActionContext) {
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw CliErrors.invalidInput(
          "A JSON body with an `input` object is required.",
        );
      }
      const parsed = schema.safeParse(input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Payload failed schema validation.",
          zodDetails(parsed.error),
        );
      }
      const now = new Date().toISOString();
      const storedPayload = stripUndefinedDeep(parsed.data);
      const isPublic = config.publicOnCreate ?? false;
      const doc: Omit<ContentDocument, "_id"> = {
        module_type: config.contentType,
        is_public: isPublic,
        created_at: now,
        updated_at: now,
        payload: storedPayload,
      };
      const result = await writeContent(ctx, config, [storedPayload], () =>
        ctx.db.collection("content").insertOne(doc as never),
      );
      const version = recordVersion({
        payload: storedPayload,
        is_public: isPublic,
        created_at: now,
        updated_at: now,
      });
      return {
        data: {
          id: String(result.insertedId),
          version,
          is_public: isPublic,
          created_at: now,
          updated_at: now,
          payload: storedPayload,
        },
        status: 201,
      };
    },

    async update(ctx: ContentActionContext) {
      if (!ctx.id || !contentIdValid(ctx.id)) {
        throw CliErrors.invalidInput("A 24-hex record id is required.");
      }
      const submittedVersion = ctx.body?.version;
      if (!versionFormatValid(submittedVersion)) {
        throw CliErrors.invalidInput(
          "An observed `version` token is required for updates.",
        );
      }
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw CliErrors.invalidInput(
          "A JSON body with an `input` object is required.",
        );
      }

      const record = requireRecord(
        await loadRecord(ctx.db, config, ctx.id),
        config.resource,
      );

      if (recordVersion(record) !== submittedVersion) {
        throw CliErrors.conflict(
          "The record changed since it was observed. Get the current record and retry.",
        );
      }

      // Reject protected fields and validate the merged payload.
      const touched = Object.keys(input);
      if (touched.length === 0) {
        throw CliErrors.invalidInput("Provide at least one field to update.");
      }
      for (const field of touched) {
        if (PROTECTED_RECORD_FIELDS.has(field)) {
          throw CliErrors.invalidInput(
            `Field "${field}" is not writable through the CLI.`,
          );
        }
      }

      const merged = {
        ...(record.payload as Record<string, unknown>),
        ...(input as Record<string, unknown>),
      };
      const parsed = schema.safeParse(merged);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Merged payload failed schema validation.",
          zodDetails(parsed.error),
        );
      }

      const now = new Date().toISOString();
      const updated = await writeContent(
        ctx,
        config,
        [record.payload, parsed.data],
        () =>
          ctx.db.collection("content").findOneAndUpdate(
            conditionFilter(record),
            {
              $set: {
                updated_at: now,
                payload: stripUndefinedDeep(parsed.data),
              },
            },
            { returnDocument: "after" },
          ),
      );
      if (!updated) {
        throw CliErrors.conflict(
          "The record changed since it was observed. Get the current record and retry.",
        );
      }
      return {
        data: projectRecord(updated as ContentRecord),
      };
    },

    async delete(ctx: ContentActionContext) {
      if (!ctx.id || !contentIdValid(ctx.id)) {
        throw CliErrors.invalidInput("A 24-hex record id is required.");
      }
      const submittedVersion = ctx.body?.version;
      if (!versionFormatValid(submittedVersion)) {
        throw CliErrors.invalidInput(
          "An observed `version` token is required for deletes.",
        );
      }
      const record = requireRecord(
        await loadRecord(ctx.db, config, ctx.id),
        config.resource,
      );
      if (recordVersion(record) !== submittedVersion) {
        throw CliErrors.conflict(
          "The record changed since it was observed. Get the current record and retry.",
        );
      }
      const deleted = await writeContent(ctx, config, [record.payload], () =>
        ctx.db.collection("content").findOneAndDelete(conditionFilter(record)),
      );
      if (!deleted) {
        throw CliErrors.conflict(
          "The record changed since it was observed. Get the current record and retry.",
        );
      }
      return { data: { id: ctx.id, deleted: true } };
    },
  };
}
