import { ObjectId } from "mongodb";
import { z } from "zod";
import { WhiteboardNoteSchema } from "@/lib/schemas";
import { CliErrors } from "../errors";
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
  createContentAdapter,
  hasMatchingTag,
  matchesSearchFields,
  paginateFilteredRecords,
  parseBooleanFilter,
  parseDeclaredFilters,
  withNormalizedId,
  type ContentActionContext,
} from "./content";

const WHITEBOARD_COLORS = [
  "none",
  "red",
  "blue",
  "green",
  "yellow",
  "purple",
  "orange",
] as const;

export const WhiteboardCreateInputSchema = WhiteboardNoteSchema.strict();

export const WhiteboardUpdateInputSchema = WhiteboardNoteSchema.partial()
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to update.",
  );

export const WhiteboardVisibilitySchema = z
  .object({ is_public: z.boolean() })
  .strict();

export function createWhiteboardAdapter() {
  const crud = createContentAdapter({
    resource: "whiteboard",
    contentType: "whiteboard_note",
  });
  return {
    ...crud,
    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, [
        "favorite",
        "color",
        "tag",
        "public",
        "search",
      ]);
      const favorite = parseBooleanFilter("favorite", filters.favorite);
      const isPublic = parseBooleanFilter("public", filters.public);
      if (
        filters.color &&
        !WHITEBOARD_COLORS.includes(
          filters.color as (typeof WHITEBOARD_COLORS)[number],
        )
      ) {
        throw CliErrors.invalidInput(
          `color must be one of: ${WHITEBOARD_COLORS.join(", ")}.`,
        );
      }

      const fingerprint = filterFingerprint(filters);
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(
            ctx.query.get("cursor") as string,
            "whiteboard",
            fingerprint,
          )
        : undefined;

      const extraFilter: Record<string, unknown> = {};
      if (favorite !== undefined) extraFilter["payload.is_favorite"] = favorite;
      if (isPublic !== undefined) extraFilter.is_public = isPublic;
      if (filters.color) extraFilter["payload.color_label"] = filters.color;

      if (!filters.tag && !filters.search) {
        const { records, nextCursor } = await fetchContentPage(ctx.db, {
          resource: "whiteboard",
          moduleType: "whiteboard_note",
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
        .find({ module_type: "whiteboard_note", ...extraFilter })
        .toArray()) as ContentRecord[];
      const matched = all.filter((record) => {
        const payload = (record.payload ?? {}) as Record<string, unknown>;
        const tags = Array.isArray(payload.tags) ? payload.tags : [];
        if (!hasMatchingTag(tags, filters.tag)) return false;
        return matchesSearchFields(
          [payload.name, payload.description, payload.color_label, ...tags],
          filters.search,
        );
      });
      return paginateFilteredRecords(matched, {
        resource: "whiteboard",
        limit,
        cursor,
        fingerprint,
      });
    },

    async duplicate(ctx: ContentActionContext) {
      const original = (await crud.get(ctx)).data;
      const payload = original.payload as Record<string, unknown>;
      return crud.create({
        ...ctx,
        body: {
          input: {
            ...payload,
            name: `Copy of ${payload.name}`.slice(0, 100),
            is_favorite: false,
          },
        },
      });
    },
    async "set-visibility"(ctx: ContentActionContext) {
      if (!ctx.id || !contentIdValid(ctx.id))
        throw CliErrors.invalidInput("A 24-hex record id is required.");
      if (!versionFormatValid(ctx.body?.version))
        throw CliErrors.invalidInput(
          "An observed `version` token is required for updates.",
        );
      const parsed = WhiteboardVisibilitySchema.safeParse(ctx.body?.input);
      if (!parsed.success)
        throw CliErrors.invalidInput("Provide a boolean is_public field.");
      const collection = ctx.db.collection("content");
      const record = (await collection.findOne({
        _id: new ObjectId(ctx.id),
        module_type: "whiteboard_note",
      })) as ContentRecord | null;
      if (!record)
        throw CliErrors.recordNotFound("whiteboard", "Record not found.");
      if (recordVersion(record) !== ctx.body?.version)
        throw CliErrors.conflict(
          "The record changed since it was observed. Get the current record and retry.",
        );
      const updated = await collection.findOneAndUpdate(
        conditionFilter(record),
        {
          $set: {
            is_public: parsed.data.is_public,
            updated_at: new Date().toISOString(),
          },
        },
        { returnDocument: "after" },
      );
      if (!updated)
        throw CliErrors.conflict(
          "The record changed since it was observed. Get the current record and retry.",
        );
      return { data: projectRecord(updated as ContentRecord) };
    },
  };
}
