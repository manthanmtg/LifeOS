import { z } from "zod";
import { normalizeBlogPublication } from "@/lib/blog-publication";
import { BlogPostSchema } from "@/lib/schemas";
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
  casUpdateRecord,
  loadTypedRecord,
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

export const BlogVisibilityInputSchema = z
  .object({ public: z.boolean() })
  .strict();

const BLOG_STATUSES = ["draft", "published", "archived"] as const;

export const BlogCreateInputSchema = BlogPostSchema.extend({
  published_at: CliDateInputSchema.optional(),
}).strict();

export const BlogUpdateInputSchema = BlogCreateInputSchema.partial()
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to update.",
  );

function normalizeBlogInput(input: Record<string, unknown>) {
  if (typeof input.published_at !== "string") return input;
  return {
    ...input,
    published_at: normalizeCliDate(input.published_at),
  };
}

export function createBlogAdapter() {
  const crud = createContentAdapter({
    resource: "blog",
    contentType: "blog_post",
    publicOnCreate: true,
  });

  async function update(ctx: ContentActionContext) {
    const input = ctx.body?.input;
    if (!input || typeof input !== "object" || Array.isArray(input)) {
      return crud.update(ctx);
    }
    const normalized = normalizeBlogInput(input);
    const current = (await crud.get(ctx)).data.payload as Record<
      string,
      unknown
    >;
    return crud.update({
      ...ctx,
      body: {
        ...ctx.body,
        input: normalizeBlogPublication(normalized, current),
      },
    });
  }

  return {
    ...crud,
    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, [
        "status",
        "slug",
        "tag",
        "search",
      ]);
      if (
        filters.status &&
        !BLOG_STATUSES.includes(
          filters.status as (typeof BLOG_STATUSES)[number],
        )
      ) {
        throw CliErrors.invalidInput(
          `status must be one of: ${BLOG_STATUSES.join(", ")}.`,
        );
      }

      const fingerprint = filterFingerprint(filters);
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(ctx.query.get("cursor") as string, "blog", fingerprint)
        : undefined;

      const extraFilter: Record<string, unknown> = {};
      if (filters.status) extraFilter["payload.status"] = filters.status;
      if (filters.slug) extraFilter["payload.slug"] = filters.slug;

      if (!filters.tag && !filters.search) {
        const { records, nextCursor } = await fetchContentPage(ctx.db, {
          resource: "blog",
          moduleType: "blog_post",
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
        .find({ module_type: "blog_post", ...extraFilter })
        .toArray()) as ContentRecord[];
      const matched = all.filter((record) => {
        const payload = (record.payload ?? {}) as Record<string, unknown>;
        const tags = Array.isArray(payload.tags) ? payload.tags : [];
        if (!hasMatchingTag(tags, filters.tag)) return false;
        return matchesSearchFields(
          [
            payload.title,
            payload.slug,
            payload.seo_description,
            payload.content,
            ...tags,
          ],
          filters.search,
        );
      });
      return paginateFilteredRecords(matched, {
        resource: "blog",
        limit,
        cursor,
        fingerprint,
      });
    },

    create(ctx: ContentActionContext) {
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        return crud.create(ctx);
      }
      const normalized = normalizeBlogInput(input);
      return crud.create({
        ...ctx,
        body: { ...ctx.body, input: normalizeBlogPublication(normalized) },
      });
    },
    update,
    publish(ctx: ContentActionContext) {
      return update({
        ...ctx,
        body: { ...ctx.body, input: { status: "published" } },
      });
    },
    async restore(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, "blog_post", ctx.id);
      if ((record.payload as Record<string, unknown>).status !== "archived")
        throw CliErrors.conflict(
          "Only archived posts can be restored to draft.",
        );
      return update({
        ...ctx,
        body: { ...ctx.body, input: { status: "draft" } },
      });
    },
    async "set-visibility"(ctx: ContentActionContext) {
      const input = BlogVisibilityInputSchema.safeParse(ctx.body?.input);
      if (!input.success)
        throw CliErrors.invalidInput("Provide a boolean public field.");
      const record = await loadTypedRecord(ctx.db, "blog_post", ctx.id);
      return {
        data: await casUpdateRecord(ctx.db, record, ctx.body?.version, {
          payload: record.payload as Record<string, unknown>,
          is_public: input.data.public,
        }),
      };
    },
    unpublish(ctx: ContentActionContext) {
      return update({
        ...ctx,
        body: { ...ctx.body, input: { status: "archived" } },
      });
    },
  };
}
