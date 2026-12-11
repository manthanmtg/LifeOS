import type { WithId, Document } from "mongodb";
import { createContentAdapter } from "./content";

/**
 * Binge adapter — generic wave-B CRUD plus a read-mode `summary` action that
 * mirrors the dashboard metrics: status counts, type counts, average rating,
 * and the most recently queued `to_watch` title as `next_up`.
 */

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
    async summary(ctx: Parameters<typeof crud.list>[0]) {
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
