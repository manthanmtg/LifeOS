/**
 * Generic content adapter for schema-backed CLI resources (wave B).
 *
 * Ordinary record access against the shared `content` collection with
 * explicit module types and field allowlists. The browser keeps its own
 * cookie-checked handlers; this adapter is reached only through the guarded
 * CLI dispatcher, which enforces authentication, module enablement and token
 * mode before any handler runs.
 */

import type { Db } from "mongodb";
import type { ZodTypeAny } from "zod";
import { SchemaRegistry } from "@/lib/schemas";
import type { ContentDocument } from "@/lib/types";
import { CliErrors, zodDetails } from "@/lib/cli/errors";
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

function getSchema(config: ContentAdapterConfig): ZodTypeAny {
  const schema = SchemaRegistry[config.contentType];
  if (!schema) {
    throw CliErrors.internalError(
      `No schema registered for ${config.contentType}.`,
    );
  }
  return schema;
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

async function loadRecord(db: Db, config: ContentAdapterConfig, id: string) {
  const collection = db.collection("content");
  const { ObjectId } = await import("mongodb");
  const record = await collection.findOne({
    _id: new ObjectId(id),
    module_type: config.contentType,
  });
  return record as ContentRecord | null;
}

function requireRecord<T>(record: T | null): T {
  if (!record) {
    // Same response for wrong module, missing parent or missing id.
    throw CliErrors.recordNotFound("content", "Record not found.");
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
      const record = requireRecord(await loadRecord(ctx.db, config, ctx.id));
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
      const result = await ctx.db.collection("content").insertOne(doc as never);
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

      const record = requireRecord(await loadRecord(ctx.db, config, ctx.id));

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
      const updated = await ctx.db.collection("content").findOneAndUpdate(
        conditionFilter(record),
        {
          $set: { updated_at: now, payload: stripUndefinedDeep(parsed.data) },
        },
        { returnDocument: "after" },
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
      const record = requireRecord(await loadRecord(ctx.db, config, ctx.id));
      if (recordVersion(record) !== submittedVersion) {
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
