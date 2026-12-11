import {
  CropPeriodConflict,
  CropPeriodSchema,
  getCropPeriodLock,
  setCropPeriodLock,
} from "@/lib/crop-history-locks";
import {
  CropIdConflictError,
  CropNotFoundError,
  CropRenameInputSchema,
  renameCrop,
} from "@/lib/crop-history-rename";
import { CliErrors, zodDetails } from "../errors";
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

export { CropRenameInputSchema as CropHistoryRenameInputSchema };

function parsePeriod(input: unknown) {
  const parsed = CropPeriodSchema.safeParse(input);
  if (!parsed.success) {
    throw CliErrors.validationFailed(
      "Provide a crop_id and schedule_period.",
      zodDetails(parsed.error),
    );
  }
  return parsed.data;
}

async function changeLock(ctx: ContentActionContext, locked: boolean) {
  const period = parsePeriod(ctx.body?.input);
  try {
    return { data: await setCropPeriodLock(ctx.db, period, locked) };
  } catch (error) {
    if (error instanceof CropPeriodConflict)
      throw CliErrors.conflict(error.message);
    throw error;
  }
}

export function createCropHistoryAdapter() {
  const crud = createContentAdapter({
    resource: "crop-history",
    contentType: "crop_history",
  });

  return {
    ...crud,
    async "period-lock-status"(ctx: ContentActionContext) {
      const period = parsePeriod(
        parseDeclaredFilters(ctx.query, ["crop_id", "schedule_period"]),
      );
      return { data: await getCropPeriodLock(ctx.db, period) };
    },
    "lock-period": (ctx: ContentActionContext) => changeLock(ctx, true),
    "unlock-period": (ctx: ContentActionContext) => changeLock(ctx, false),
    async "rename-crop"(ctx: ContentActionContext) {
      const parsed = CropRenameInputSchema.safeParse(ctx.body?.input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Provide the current crop_id plus the new_crop_id and/or name to set.",
          zodDetails(parsed.error),
        );
      }
      try {
        return { data: await renameCrop(ctx.db, parsed.data) };
      } catch (error) {
        if (error instanceof CropNotFoundError)
          throw CliErrors.recordNotFound("crop-history", error.message);
        if (error instanceof CropIdConflictError)
          throw CliErrors.conflict(error.message);
        throw error;
      }
    },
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
