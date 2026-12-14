import type { WithId, Document } from "mongodb";
import { BingeItemSchema } from "@/lib/schemas";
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
  matchesSearchFields,
  paginateFilteredRecords,
  parseBooleanFilter,
  parseDeclaredFilters,
  parseEnumFilter,
  withNormalizedId,
  type ContentActionContext,
} from "./content";

/**
 * Binge adapter — CRUD with list filters (`status`, `type`, `platform`,
 * `rewatched`, `search`) plus a read-mode `summary` action that mirrors the
 * dashboard metrics: status counts, type counts, average rating, and the most
 * recently queued `to_watch` title as `next_up`.
 */

const BINGE_TYPES = ["movie", "series", "documentary", "anime"] as const;
const BINGE_STATUSES = [
  "to_watch",
  "watching",
  "completed",
  "dropped",
] as const;

export const BingeCreateInputSchema = BingeItemSchema.strict();

export const BingeUpdateInputSchema = BingeItemSchema.partial()
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to update.",
  );

interface BingeRecord extends WithId<Document> {
  payload: Record<string, unknown>;
}

export function createBingeAdapter() {
  const crud = createContentAdapter({
    resource: "binge",
    contentType: "binge_item",
  });

  return {
    ...crud,
    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, [
        "status",
        "type",
        "platform",
        "rewatched",
        "search",
      ]);
      const status = parseEnumFilter("status", filters.status, BINGE_STATUSES);
      const type = parseEnumFilter("type", filters.type, BINGE_TYPES);
      const rewatched = parseBooleanFilter("rewatched", filters.rewatched);

      const fingerprint = filterFingerprint(filters);
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(ctx.query.get("cursor") as string, "binge", fingerprint)
        : undefined;

      const extraFilter: Record<string, unknown> = {};
      if (status) extraFilter["payload.status"] = status;
      if (type) extraFilter["payload.type"] = type;
      if (rewatched !== undefined) extraFilter["payload.rewatched"] = rewatched;

      if (!filters.platform && !filters.search) {
        const { records, nextCursor } = await fetchContentPage(ctx.db, {
          resource: "binge",
          moduleType: "binge_item",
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

      const platformNeedle = filters.platform
        ?.trim()
        .toLocaleLowerCase("en-US");
      const all = (await ctx.db
        .collection<ContentRecord>("content")
        .find({ module_type: "binge_item", ...extraFilter })
        .toArray()) as ContentRecord[];
      const matched = all.filter((record) => {
        const payload = (record.payload ?? {}) as Record<string, unknown>;
        if (platformNeedle) {
          const platform =
            typeof payload.platform === "string"
              ? payload.platform.trim().toLocaleLowerCase("en-US")
              : "";
          if (platform !== platformNeedle) return false;
        }
        return matchesSearchFields(
          [
            payload.title,
            payload.genre,
            payload.platform,
            payload.recommended_by,
            payload.notes,
          ],
          filters.search,
        );
      });
      return paginateFilteredRecords(matched, {
        resource: "binge",
        limit,
        cursor,
        fingerprint,
      });
    },

    async summary(ctx: ContentActionContext) {
      const records = (await ctx.db
        .collection<BingeRecord>("content")
        .find({ module_type: "binge_item" })
        .toArray()) as BingeRecord[];

      let watching = 0;
      let completed = 0;
      let toWatch = 0;
      let dropped = 0;
      let movie = 0;
      let series = 0;
      let documentary = 0;
      let anime = 0;
      let ratingSum = 0;
      let ratedCount = 0;
      let nextUp: Record<string, unknown> | null = null;

      for (const record of records) {
        const payload = (record.payload ?? {}) as Record<string, unknown>;
        const status = payload.status as string | undefined;
        if (status === "watching") watching += 1;
        else if (status === "completed") completed += 1;
        else if (status === "to_watch") toWatch += 1;
        else if (status === "dropped") dropped += 1;

        const type = payload.type as string | undefined;
        if (type === "movie") movie += 1;
        else if (type === "series") series += 1;
        else if (type === "documentary") documentary += 1;
        else if (type === "anime") anime += 1;

        const rating = payload.rating as number | undefined;
        if (typeof rating === "number") {
          ratingSum += rating;
          ratedCount += 1;
        }

        if (status === "to_watch") {
          // Most recently queued wins; ties break on the stable record id.
          const createdAt = String(record.created_at ?? "");
          const previous: Record<string, unknown> | null = nextUp;
          const current: string = previous
            ? String((previous.created_at as string) ?? "")
            : "";
          if (
            !previous ||
            createdAt > current ||
            (createdAt === current &&
              String(record._id) > String(previous.id as string))
          ) {
            nextUp = {
              id: String(record._id),
              title: payload.title,
              type: payload.type,
              recommended_by: payload.recommended_by,
              created_at: createdAt,
            };
          }
        }
      }

      return {
        data: {
          total: records.length,
          to_watch: toWatch,
          watching,
          completed,
          dropped,
          avg_rating: ratedCount > 0 ? ratingSum / ratedCount : 0,
          by_type: {
            movie,
            series,
            documentary,
            anime,
          },
          next_up: nextUp,
        },
      };
    },
  };
}
