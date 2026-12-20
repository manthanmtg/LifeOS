import { z } from "zod";
import { CompassTaskSchema } from "@/lib/schemas";
import { CliErrors, zodDetails } from "../errors";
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
  parseDeclaredFilters,
  withNormalizedId,
  type ContentActionContext,
} from "./content";

const COMPASS_STATUSES = ["backlog", "in_progress", "review", "done"] as const;
const COMPASS_PRIORITIES = ["p1", "p2", "p3", "p4", "p5"] as const;

export const CompassCreateInputSchema = CompassTaskSchema.extend({
  target_date: CliDateInputSchema.optional(),
}).strict();

export const CompassUpdateInputSchema = CompassCreateInputSchema.partial()
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to update.",
  );

export const CompassMoveSchema = z
  .object({
    status: z.enum(COMPASS_STATUSES),
  })
  .strict();

function normalizeCompassInput(input: Record<string, unknown>) {
  if (typeof input.target_date !== "string") return input;
  return {
    ...input,
    target_date: normalizeCliDate(input.target_date),
  };
}

export function createCompassAdapter() {
  const crud = createContentAdapter({
    resource: "compass",
    contentType: "compass_task",
  });
  return {
    ...crud,
    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, [
        "status",
        "priority",
        "tag",
        "search",
      ]);
      if (
        filters.status &&
        !COMPASS_STATUSES.includes(
          filters.status as (typeof COMPASS_STATUSES)[number],
        )
      ) {
        throw CliErrors.invalidInput(
          `status must be one of: ${COMPASS_STATUSES.join(", ")}.`,
        );
      }
      if (
        filters.priority &&
        !COMPASS_PRIORITIES.includes(
          filters.priority as (typeof COMPASS_PRIORITIES)[number],
        )
      ) {
        throw CliErrors.invalidInput(
          `priority must be one of: ${COMPASS_PRIORITIES.join(", ")}.`,
        );
      }

      const fingerprint = filterFingerprint(filters);
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(
            ctx.query.get("cursor") as string,
            "compass",
            fingerprint,
          )
        : undefined;

      const extraFilter: Record<string, unknown> = {};
      if (filters.status) extraFilter["payload.status"] = filters.status;
      if (filters.priority) extraFilter["payload.priority"] = filters.priority;

      if (!filters.tag && !filters.search) {
        const { records, nextCursor } = await fetchContentPage(ctx.db, {
          resource: "compass",
          moduleType: "compass_task",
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
        .find({ module_type: "compass_task", ...extraFilter })
        .toArray()) as ContentRecord[];
      const matched = all.filter((record) => {
        const payload = (record.payload ?? {}) as Record<string, unknown>;
        const tags = Array.isArray(payload.category_tags)
          ? payload.category_tags
          : [];
        if (!hasMatchingTag(tags, filters.tag)) return false;
        const checklistTexts = Array.isArray(payload.checklist)
          ? payload.checklist
              .filter(
                (item): item is Record<string, unknown> =>
                  Boolean(item) && typeof item === "object",
              )
              .map((item) => item.text)
          : [];
        return matchesSearchFields(
          [payload.title, payload.description, ...tags, ...checklistTexts],
          filters.search,
        );
      });
      return paginateFilteredRecords(matched, {
        resource: "compass",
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
        body: { ...ctx.body, input: normalizeCompassInput(input) },
      });
    },

    async update(ctx: ContentActionContext) {
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        return crud.update(ctx);
      }
      return crud.update({
        ...ctx,
        body: { ...ctx.body, input: normalizeCompassInput(input) },
      });
    },

    async move(ctx: ContentActionContext) {
      const parsed = CompassMoveSchema.safeParse(ctx.body?.input);
      if (!parsed.success)
        throw CliErrors.validationFailed(
          "Invalid board status.",
          zodDetails(parsed.error),
        );
      return crud.update({ ...ctx, body: { ...ctx.body, input: parsed.data } });
    },
  };
}
