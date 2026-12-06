import { SnippetSchema } from "@/lib/schemas";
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

export const SnippetCreateInputSchema = SnippetSchema.strict();

export const SnippetUpdateInputSchema = SnippetCreateInputSchema.partial()
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to update.",
  );

export function createSnippetsAdapter() {
  const crud = createContentAdapter({
    resource: "snippets",
    contentType: "snippet",
  });

  return {
    ...crud,
    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, [
        "language",
        "favorite",
        "tag",
        "search",
      ]);
      const favorite = parseBooleanFilter("favorite", filters.favorite);

      const fingerprint = filterFingerprint(filters);
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(
            ctx.query.get("cursor") as string,
            "snippets",
            fingerprint,
          )
        : undefined;

      const extraFilter: Record<string, unknown> = {};
      if (favorite !== undefined) extraFilter["payload.is_favorite"] = favorite;

      if (!filters.language && !filters.tag && !filters.search) {
        const { records, nextCursor } = await fetchContentPage(ctx.db, {
          resource: "snippets",
          moduleType: "snippet",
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

      const langNeedle = filters.language?.trim().toLocaleLowerCase("en-US");
      const all = (await ctx.db
        .collection<ContentRecord>("content")
        .find({ module_type: "snippet", ...extraFilter })
        .toArray()) as ContentRecord[];
      const matched = all.filter((record) => {
        const payload = (record.payload ?? {}) as Record<string, unknown>;
        if (langNeedle) {
          const lang =
            typeof payload.language === "string"
              ? payload.language.trim().toLocaleLowerCase("en-US")
              : "";
          if (lang !== langNeedle) return false;
        }
        const tags = Array.isArray(payload.tags) ? payload.tags : [];
        if (!hasMatchingTag(tags, filters.tag)) return false;
        return matchesSearchFields(
          [
            payload.title,
            payload.language,
            payload.description,
            payload.code,
            ...tags,
          ],
          filters.search,
        );
      });
      return paginateFilteredRecords(matched, {
        resource: "snippets",
        limit,
        cursor,
        fingerprint,
      });
    },
  };
}
