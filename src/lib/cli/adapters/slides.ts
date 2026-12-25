/**
 * Slides CLI adapter (`deck`).
 */

import { z } from "zod";
import { FORMATS, LINK_FORMATS } from "@/modules/slides/types";
import { markdownName } from "@/modules/slides/marp-source";
import {
  DeckFields,
  DeckSchema,
  DeckUrlMaxLength,
  SafeFilenameSchema,
} from "@/lib/schemas";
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
  createContentAdapter,
  hasMatchingTag,
  loadTypedRecord,
  matchesSearchFields,
  paginateFilteredRecords,
  parseDeclaredFilters,
  parseEnumFilter,
  PROTECTED_RECORD_FIELDS,
  withNormalizedId,
  type ContentActionContext,
} from "./content";

const DECK_VISIBILITIES = ["public", "private", "link_only"] as const;

export const SlidesCreateInputSchema = DeckSchema.strict();

export const SlidesUpdateInputSchema = DeckFields.partial()
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to update.",
  );

export const SlidesLinkInputSchema = z
  .object({
    deck_url: z
      .string()
      .trim()
      .url("Must be a valid URL")
      .max(2048)
      .refine((url) => /^https?:\/\//i.test(url), "Must use HTTP or HTTPS"),
    format: z.enum(LINK_FORMATS).default("url"),
    embed_enabled: z.boolean().optional(),
  })
  .strict();

export const SlidesUploadInputSchema = z
  .object({
    file_name: SafeFilenameSchema,
    deck_url: z
      .string()
      .trim()
      .max(DeckUrlMaxLength, "Deck URL or upload data is too large")
      .refine(
        (v) =>
          /^data:[a-z0-9.+-]+\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+$/i.test(v),
        "deck_url must be a valid base64 data URL.",
      ),
    format: z.enum(["html", "pdf", "pptx", "marp"]).optional(),
    file_size: z
      .number()
      .int()
      .min(1)
      .max(10 * 1024 * 1024)
      .optional(),
  })
  .strict();

export const SlidesVisibilityInputSchema = z
  .object({
    visibility: z.enum(["public", "private", "link_only"]),
  })
  .strict();

function trimDeckForList(record: ContentRecord) {
  const projected = projectRecord(withNormalizedId(record));
  const p = { ...(projected.payload as Record<string, unknown>) };
  if (typeof p.deck_url === "string" && p.deck_url.startsWith("data:")) {
    p.deck_url = "[inline upload]";
  }
  return { ...projected, payload: p };
}

function inferFormatFromFileName(name: string) {
  if (/\.(md|markdown|marp)$/i.test(name)) return "marp";
  const lower = name.toLowerCase();
  if (lower.endsWith(".pdf")) return "pdf";
  if (lower.endsWith(".ppt") || lower.endsWith(".pptx")) return "pptx";
  return "html";
}

export function createSlidesAdapter() {
  const crud = createContentAdapter({
    resource: "slides",
    contentType: "deck",
  });

  return {
    ...crud,
    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, [
        "format",
        "visibility",
        "topic",
        "tag",
        "search",
      ]);
      const format = parseEnumFilter("format", filters.format, FORMATS);
      const visibility = parseEnumFilter(
        "visibility",
        filters.visibility,
        DECK_VISIBILITIES,
      );

      const fingerprint = filterFingerprint(filters);
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(ctx.query.get("cursor") as string, "slides", fingerprint)
        : undefined;

      const extraFilter: Record<string, unknown> = {};
      if (format) extraFilter["payload.format"] = format;
      if (visibility) extraFilter["payload.visibility"] = visibility;
      if (filters.topic) extraFilter["payload.topic"] = filters.topic;

      if (!filters.tag && !filters.search) {
        const { records, nextCursor } = await fetchContentPage(ctx.db, {
          resource: "slides",
          moduleType: "deck",
          limit,
          cursor,
          fingerprint,
          extraFilter,
        });
        return { data: records.map(trimDeckForList), nextCursor };
      }

      const all = (await ctx.db
        .collection<ContentRecord>("content")
        .find({ module_type: "deck", ...extraFilter })
        .toArray()) as ContentRecord[];
      const matched = all.filter((record) => {
        const p = (record.payload ?? {}) as Record<string, unknown>;
        if (!hasMatchingTag(p.tags, filters.tag)) return false;
        const tags = Array.isArray(p.tags) ? (p.tags as unknown[]) : [];
        return matchesSearchFields(
          [p.title, p.description, p.author, p.topic, ...tags],
          filters.search,
        );
      });
      return paginateFilteredRecords(matched, {
        resource: "slides",
        limit,
        cursor,
        fingerprint,
        project: trimDeckForList,
      });
    },

    async create(ctx: ContentActionContext) {
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw CliErrors.invalidInput(
          "A JSON body with an `input` object is required.",
        );
      }
      const parsed = SlidesCreateInputSchema.safeParse(input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Deck failed validation.",
          zodDetails(parsed.error),
        );
      }
      const now = new Date().toISOString();
      const storedPayload = stripUndefinedDeep(parsed.data);
      const isPublic = parsed.data.visibility === "public";
      const doc: Omit<ContentDocument, "_id"> = {
        module_type: "deck",
        is_public: isPublic,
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
            is_public: isPublic,
            created_at: now,
            updated_at: now,
          }),
          is_public: isPublic,
          created_at: now,
          updated_at: now,
          payload: storedPayload,
        },
        status: 201,
      };
    },

    async update(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, "deck", ctx.id);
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
      const parsedPartial = SlidesUpdateInputSchema.safeParse(input);
      if (!parsedPartial.success) {
        throw CliErrors.validationFailed(
          "Deck update failed validation.",
          zodDetails(parsedPartial.error),
        );
      }
      const merged = {
        ...(record.payload as Record<string, unknown>),
        ...parsedPartial.data,
      };
      const verified = DeckSchema.safeParse(merged);
      if (!verified.success) {
        throw CliErrors.validationFailed(
          "Merged deck failed schema validation.",
          zodDetails(verified.error),
        );
      }
      return {
        data: await casUpdateRecord(ctx.db, record, ctx.body?.version, {
          payload: verified.data as Record<string, unknown>,
          is_public: verified.data.visibility === "public",
        }),
      };
    },

    async link(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, "deck", ctx.id);
      const parsed = SlidesLinkInputSchema.safeParse(ctx.body?.input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Deck link failed validation.",
          zodDetails(parsed.error),
        );
      }
      const nextPayload: Record<string, unknown> = {
        ...(record.payload as Record<string, unknown>),
        deck_url: parsed.data.deck_url,
        format: parsed.data.format,
        ...(parsed.data.embed_enabled !== undefined
          ? { embed_enabled: parsed.data.embed_enabled }
          : {}),
      };
      delete nextPayload.file_name;
      delete nextPayload.file_size;
      const verified = DeckSchema.safeParse(nextPayload);
      if (!verified.success) {
        throw CliErrors.validationFailed(
          "Deck failed schema validation.",
          zodDetails(verified.error),
        );
      }
      return {
        data: await casUpdateRecord(ctx.db, record, ctx.body?.version, {
          payload: verified.data as Record<string, unknown>,
        }),
      };
    },

    async upload(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, "deck", ctx.id);
      const parsed = SlidesUploadInputSchema.safeParse(ctx.body?.input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Deck upload failed validation.",
          zodDetails(parsed.error),
        );
      }
      const commaIdx = parsed.data.deck_url.indexOf(",");
      const b64 = commaIdx >= 0 ? parsed.data.deck_url.slice(commaIdx + 1) : "";
      const decodedBytes = Buffer.byteLength(b64, "base64");
      const fileSize = parsed.data.file_size ?? decodedBytes;
      if (fileSize > 10 * 1024 * 1024) {
        throw CliErrors.validationFailed(
          "Uploaded deck cannot exceed 10 MB.",
          [],
        );
      }

      const nextPayload = {
        ...(record.payload as Record<string, unknown>),
        file_name: parsed.data.file_name,
        file_size: fileSize,
        deck_url: parsed.data.deck_url,
        format:
          parsed.data.format ?? inferFormatFromFileName(parsed.data.file_name),
      };
      const verified = DeckSchema.safeParse(nextPayload);
      if (!verified.success) {
        throw CliErrors.validationFailed(
          "Deck upload failed schema validation.",
          zodDetails(verified.error),
        );
      }
      return {
        data: await casUpdateRecord(ctx.db, record, ctx.body?.version, {
          payload: verified.data as Record<string, unknown>,
        }),
      };
    },

    async download(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, "deck", ctx.id);
      const p = record.payload as Record<string, unknown>;
      const deckUrl = typeof p.deck_url === "string" ? p.deck_url : "";
      if (!deckUrl) {
        throw CliErrors.recordNotFound(
          "slides",
          "Deck has no linked or uploaded source.",
        );
      }
      if (deckUrl.startsWith("data:")) {
        const match = /^data:([^;]+);base64,(.*)$/i.exec(deckUrl);
        if (!match) {
          throw CliErrors.invalidInput("Stored deck data URL is invalid.");
        }
        return {
          data: {
            kind: "inline",
            id: String(record._id),
            file_name:
              p.file_name ??
              (p.format === "marp"
                ? markdownName(String(p.title))
                : `${String(p.title || "deck")}.${String(p.format || "bin")}`),
            content_type: match[1],
            file_size: p.file_size ?? Buffer.byteLength(match[2], "base64"),
            encoding: "base64",
            data: match[2],
          },
        };
      }
      return {
        data: {
          kind: "external",
          id: String(record._id),
          format: p.format ?? "url",
          deck_url: deckUrl,
        },
      };
    },

    async "set-visibility"(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, "deck", ctx.id);
      const parsed = SlidesVisibilityInputSchema.safeParse(ctx.body?.input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Visibility input failed validation.",
          zodDetails(parsed.error),
        );
      }
      const nextPayload = {
        ...(record.payload as Record<string, unknown>),
        visibility: parsed.data.visibility,
      };
      const verified = DeckSchema.safeParse(nextPayload);
      if (!verified.success) {
        throw CliErrors.validationFailed(
          "Deck failed schema validation.",
          zodDetails(verified.error),
        );
      }
      return {
        data: await casUpdateRecord(ctx.db, record, ctx.body?.version, {
          payload: verified.data as Record<string, unknown>,
          is_public: parsed.data.visibility === "public",
        }),
      };
    },
  };
}
