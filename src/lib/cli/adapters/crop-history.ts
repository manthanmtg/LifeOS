import { CropHistorySchema } from "@/lib/schemas";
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
  parseDeclaredFilters,
  withNormalizedId,
  type ContentActionContext,
} from "./content";

export const CropHistoryCreateInputSchema = CropHistorySchema.strict();

export const CropHistoryUpdateInputSchema =
  CropHistoryCreateInputSchema.partial()
    .strict()
    .refine(
      (value) => Object.keys(value).length > 0,
      "Provide at least one field to update.",
    );

export function createCropHistoryAdapter() {
  const crud = createContentAdapter({
    resource: "crop-history",
    contentType: "crop_history",
  });

  return {
    ...crud,
    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, [
        "crop_id",
        "schedule_period",
        "search",
      ]);

      const fingerprint = filterFingerprint(filters);
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(
            ctx.query.get("cursor") as string,
            "crop-history",
            fingerprint,
          )
        : undefined;

      const extraFilter: Record<string, unknown> = {};
      if (filters.crop_id) extraFilter["payload.crop_id"] = filters.crop_id;
      if (filters.schedule_period) {
        extraFilter["payload.schedule_period"] = filters.schedule_period;
      }

      if (!filters.search) {
        const { records, nextCursor } = await fetchContentPage(ctx.db, {
          resource: "crop-history",
          moduleType: "crop_history",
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
        .find({ module_type: "crop_history", ...extraFilter })
        .toArray()) as ContentRecord[];
      const matched = all.filter((record) => {
        const payload = (record.payload ?? {}) as Record<string, unknown>;
        return matchesSearchFields(
          [payload.crop_id, payload.schedule_period, payload.notes],
          filters.search,
        );
      });
      return paginateFilteredRecords(matched, {
        resource: "crop-history",
        limit,
        cursor,
        fingerprint,
      });
    },
  };
}
