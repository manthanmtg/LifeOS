import { IdeaSchema } from "@/lib/schemas";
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

const IDEA_STATUSES = ["raw", "exploring", "archived"] as const;
const IDEA_PRIORITIES = ["high", "medium", "low"] as const;

export const IdeaCreateInputSchema = IdeaSchema.extend({
  promoted_at: CliDateInputSchema.optional(),
}).strict();

export const IdeaUpdateInputSchema = IdeaCreateInputSchema.partial()
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to update.",
  );

function normalizeIdeaInput(input: Record<string, unknown>) {
  const next = { ...input };
  if (typeof next.promoted_at === "string") {
    next.promoted_at = normalizeCliDate(next.promoted_at);
  }
  if (next.promoted_to_portfolio === true && next.promoted_at === undefined) {
    next.promoted_at = new Date().toISOString();
  }
  return next;
}

export function createIdeasAdapter() {
  const crud = createContentAdapter({
    resource: "ideas",
    contentType: "idea",
  });

  return {
    ...crud,
    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, [
        "status",
        "priority",
        "category",
        "tag",
        "promoted",
        "search",
      ]);
      if (
        filters.status &&
        !IDEA_STATUSES.includes(
          filters.status as (typeof IDEA_STATUSES)[number],
        )
      ) {
        throw CliErrors.invalidInput(
          `status must be one of: ${IDEA_STATUSES.join(", ")}.`,
        );
      }
      if (
        filters.priority &&
        !IDEA_PRIORITIES.includes(
          filters.priority as (typeof IDEA_PRIORITIES)[number],
        )
      ) {
        throw CliErrors.invalidInput(
          `priority must be one of: ${IDEA_PRIORITIES.join(", ")}.`,
        );
      }
      const promoted = parseBooleanFilter("promoted", filters.promoted);

      const fingerprint = filterFingerprint(filters);
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(ctx.query.get("cursor") as string, "ideas", fingerprint)
        : undefined;

      const extraFilter: Record<string, unknown> = {};
      if (filters.status) extraFilter["payload.status"] = filters.status;
      if (filters.priority) extraFilter["payload.priority"] = filters.priority;
      if (filters.category) extraFilter["payload.category"] = filters.category;
      if (promoted !== undefined) {
        extraFilter["payload.promoted_to_portfolio"] = promoted;
      }

      if (!filters.tag && !filters.search) {
        const { records, nextCursor } = await fetchContentPage(ctx.db, {
          resource: "ideas",
          moduleType: "idea",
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
        .find({ module_type: "idea", ...extraFilter })
        .toArray()) as ContentRecord[];
      const matched = all.filter((record) => {
        const payload = (record.payload ?? {}) as Record<string, unknown>;
        const tags = Array.isArray(payload.tags) ? payload.tags : [];
        if (!hasMatchingTag(tags, filters.tag)) return false;
        return matchesSearchFields(
          [
            payload.title,
            payload.description,
            payload.notes,
            payload.category,
            ...tags,
          ],
          filters.search,
        );
      });
      return paginateFilteredRecords(matched, {
        resource: "ideas",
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
        body: { ...ctx.body, input: normalizeIdeaInput(input) },
      });
    },

    async update(ctx: ContentActionContext) {
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        return crud.update(ctx);
      }
      return crud.update({
        ...ctx,
        body: { ...ctx.body, input: normalizeIdeaInput(input) },
      });
    },
  };
}
