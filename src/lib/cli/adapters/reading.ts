import { ReadingItemSchema } from "@/lib/schemas";
import { extractDomain } from "@/modules/reading/utils";
import { CliErrors } from "../errors";
import {
  decodeCursor,
  fetchContentPage,
  filterFingerprint,
  parseLimit,
  projectRecord,
  type ContentRecord,
} from "../version";
import {
  CliDateInputSchema,
  createContentAdapter,
  hasMatchingTag,
  matchesSearchFields,
  normalizeCliDate,
  paginateFilteredRecords,
  parseBooleanFilter,
  parseDeclaredFilters,
  withNormalizedId,
  type ContentActionContext,
} from "./content";

const READING_PRIORITIES = ["high", "medium", "low"] as const;

export const ReadingCreateInputSchema = ReadingItemSchema.extend({
  read_at: CliDateInputSchema.optional(),
}).strict();

export const ReadingUpdateInputSchema = ReadingCreateInputSchema.partial()
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to update.",
  );

function normalizeReadingInput(input: Record<string, unknown>) {
  const next = { ...input };
  if (typeof next.url === "string" && next.source_domain === undefined) {
    const domain = extractDomain(next.url);
    if (domain) next.source_domain = domain;
  }
  if (typeof next.read_at === "string") {
    next.read_at = normalizeCliDate(next.read_at);
  }
  if (next.is_read === true && next.read_at === undefined) {
    next.read_at = new Date().toISOString();
  }
  return next;
}

export function createReadingAdapter() {
  const crud = createContentAdapter({
    resource: "reading",
    contentType: "reading_item",
  });

  return {
    ...crud,
    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, [
        "read",
        "priority",
        "type",
        "tag",
        "search",
      ]);
      const isRead = parseBooleanFilter("read", filters.read);
      if (
        filters.priority &&
        !READING_PRIORITIES.includes(
          filters.priority as (typeof READING_PRIORITIES)[number],
        )
      ) {
        throw CliErrors.invalidInput(
          `priority must be one of: ${READING_PRIORITIES.join(", ")}.`,
        );
      }

      const fingerprint = filterFingerprint(filters);
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(
            ctx.query.get("cursor") as string,
            "reading",
            fingerprint,
          )
        : undefined;

      const extraFilter: Record<string, unknown> = {};
      if (isRead !== undefined) extraFilter["payload.is_read"] = isRead;
      if (filters.priority) extraFilter["payload.priority"] = filters.priority;
      if (filters.type) extraFilter["payload.type"] = filters.type;

      if (!filters.tag && !filters.search) {
        const { records, nextCursor } = await fetchContentPage(ctx.db, {
          resource: "reading",
          moduleType: "reading_item",
          limit,
          cursor,
          fingerprint,
          extraFilter,
        });
        return {
          data: records.map((record) =>
            projectRecord(withNormalizedId(record)),
          ),
          nextCursor,
        };
      }

      const all = (await ctx.db
        .collection<ContentRecord>("content")
        .find({ module_type: "reading_item", ...extraFilter })
        .toArray()) as ContentRecord[];
      const matched = all.filter((record) => {
        const payload = (record.payload ?? {}) as Record<string, unknown>;
        const tags = Array.isArray(payload.tags) ? payload.tags : [];
        if (!hasMatchingTag(tags, filters.tag)) return false;
        return matchesSearchFields(
          [
            payload.title,
            payload.source_domain,
            payload.type,
            payload.notes,
            ...tags,
          ],
          filters.search,
        );
      });
      return paginateFilteredRecords(matched, {
        resource: "reading",
        limit,
        cursor,
        fingerprint,
      });
    },

    async create(ctx: ContentActionContext) {
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        return crud.create(ctx);
      }
      return crud.create({
        ...ctx,
        body: { ...ctx.body, input: normalizeReadingInput(input) },
      });
    },

    async update(ctx: ContentActionContext) {
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        return crud.update(ctx);
      }
      return crud.update({
        ...ctx,
        body: { ...ctx.body, input: normalizeReadingInput(input) },
      });
    },
  };
}
