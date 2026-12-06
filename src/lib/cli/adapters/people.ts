import { PersonSchema } from "@/lib/schemas";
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
  createContentAdapter,
  hasMatchingTag,
  matchesSearchFields,
  paginateFilteredRecords,
  parseBooleanFilter,
  parseDeclaredFilters,
  withNormalizedId,
  type ContentActionContext,
} from "./content";

const PERSON_RELATIONSHIPS = [
  "family",
  "friend",
  "colleague",
  "acquaintance",
  "mentor",
  "client",
  "other",
] as const;

export const PersonCreateInputSchema = PersonSchema.strict();

export const PersonUpdateInputSchema = PersonCreateInputSchema.partial()
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to update.",
  );

function normalizePersonInput(input: Record<string, unknown>) {
  if (
    input.last_contacted !== undefined ||
    !Array.isArray(input.interactions) ||
    input.interactions.length === 0
  ) {
    return input;
  }
  const dates = input.interactions
    .map((entry) =>
      entry && typeof entry === "object" && "date" in entry
        ? (entry as { date?: unknown }).date
        : undefined,
    )
    .filter((date): date is string => typeof date === "string" && date !== "");
  if (dates.length === 0) return input;
  const latest = dates.reduce((a, b) => (a > b ? a : b));
  return { ...input, last_contacted: latest };
}

export function createPeopleAdapter() {
  const crud = createContentAdapter({
    resource: "people",
    contentType: "person",
  });

  return {
    ...crud,
    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, [
        "relationship",
        "favorite",
        "tag",
        "search",
      ]);
      if (
        filters.relationship &&
        !PERSON_RELATIONSHIPS.includes(
          filters.relationship as (typeof PERSON_RELATIONSHIPS)[number],
        )
      ) {
        throw CliErrors.invalidInput(
          `relationship must be one of: ${PERSON_RELATIONSHIPS.join(", ")}.`,
        );
      }
      const favorite = parseBooleanFilter("favorite", filters.favorite);

      const fingerprint = filterFingerprint(filters);
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(ctx.query.get("cursor") as string, "people", fingerprint)
        : undefined;

      const extraFilter: Record<string, unknown> = {};
      if (filters.relationship) {
        extraFilter["payload.relationship"] = filters.relationship;
      }
      if (favorite !== undefined) extraFilter["payload.is_favorite"] = favorite;

      if (!filters.tag && !filters.search) {
        const { records, nextCursor } = await fetchContentPage(ctx.db, {
          resource: "people",
          moduleType: "person",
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
        .find({ module_type: "person", ...extraFilter })
        .toArray()) as ContentRecord[];
      const matched = all.filter((record) => {
        const payload = (record.payload ?? {}) as Record<string, unknown>;
        const tags = Array.isArray(payload.tags) ? payload.tags : [];
        const interests = Array.isArray(payload.interests)
          ? payload.interests
          : [];
        if (!hasMatchingTag(tags, filters.tag)) return false;
        return matchesSearchFields(
          [
            payload.name,
            payload.relationship,
            payload.company,
            payload.role,
            payload.email,
            payload.phone,
            payload.notes,
            ...interests,
            ...tags,
          ],
          filters.search,
        );
      });
      return paginateFilteredRecords(matched, {
        resource: "people",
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
        body: { ...ctx.body, input: normalizePersonInput(input) },
      });
    },

    async update(ctx: ContentActionContext) {
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        return crud.update(ctx);
      }
      return crud.update({
        ...ctx,
        body: { ...ctx.body, input: normalizePersonInput(input) },
      });
    },
  };
}
