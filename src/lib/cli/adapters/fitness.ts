import {
  activities,
  FITNESS_BCA,
  FITNESS_WEIGH_IN,
  FITNESS_WORKOUT,
  FitnessBcaSchema,
  FitnessWeighInSchema,
  FitnessWorkoutSchema,
} from "@/modules/fitness/model";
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
  matchesSearchFields,
  paginateFilteredRecords,
  parseDeclaredFilters,
  parseEnumFilter,
  withNormalizedId,
  type ContentActionContext,
} from "./content";

const ACTIVITY_KEYS = Object.keys(activities) as (keyof typeof activities)[];
const CALENDAR_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const FitnessWorkoutCreateInputSchema = FitnessWorkoutSchema;
export const FitnessWorkoutUpdateInputSchema = FitnessWorkoutSchema.partial()
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to update.",
  );

export const FitnessBcaCreateInputSchema = FitnessBcaSchema;
export const FitnessBcaUpdateInputSchema = FitnessBcaSchema.partial()
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to update.",
  );

export const FitnessWeighInCreateInputSchema = FitnessWeighInSchema;
export const FitnessWeighInUpdateInputSchema = FitnessWeighInSchema.partial()
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to update.",
  );

function parseCalendarDateFilter(
  name: string,
  raw: string | undefined,
): string | undefined {
  if (raw === undefined) return undefined;
  const trimmed = raw.trim();
  if (!CALENDAR_DATE_RE.test(trimmed)) {
    throw CliErrors.invalidInput(`${name} must use YYYY-MM-DD.`);
  }
  const probe = new Date(`${trimmed}T00:00:00.000Z`);
  if (
    Number.isNaN(probe.getTime()) ||
    probe.toISOString().slice(0, 10) !== trimmed
  ) {
    throw CliErrors.invalidInput(`"${raw}" is not a real calendar date.`);
  }
  return trimmed;
}

function parseDateBounds(filters: Record<string, string>) {
  const from = parseCalendarDateFilter("from", filters.from);
  const to = parseCalendarDateFilter("to", filters.to);
  if (from && to && from > to) {
    throw CliErrors.invalidInput("`from` cannot be after `to`.");
  }
  return { from, to };
}

function dateRangeFilter(
  from: string | undefined,
  to: string | undefined,
): Record<string, string> | undefined {
  if (!from && !to) return undefined;
  const range: Record<string, string> = {};
  if (from) range.$gte = from;
  if (to) range.$lte = to;
  return range;
}

async function listFitnessRecords(
  ctx: ContentActionContext,
  options: {
    resource: string;
    contentType: string;
    filters: Record<string, string>;
    extraFilter: Record<string, unknown>;
    inMemoryPredicate?: (record: ContentRecord) => boolean;
  },
) {
  const limit = parseLimit(ctx.query.get("limit"));
  const fingerprint = filterFingerprint(options.filters);
  const cursor = ctx.query.get("cursor")
    ? decodeCursor(
        ctx.query.get("cursor") as string,
        options.resource,
        fingerprint,
      )
    : undefined;

  if (!options.inMemoryPredicate) {
    const { records, nextCursor } = await fetchContentPage(ctx.db, {
      resource: options.resource,
      moduleType: options.contentType,
      limit,
      cursor,
      fingerprint,
      extraFilter: options.extraFilter,
    });
    return {
      data: records.map((record) => projectRecord(withNormalizedId(record))),
      nextCursor,
    };
  }

  const all = (await ctx.db
    .collection<ContentRecord>("content")
    .find({ module_type: options.contentType, ...options.extraFilter })
    .toArray()) as ContentRecord[];
  const matched = all.filter(options.inMemoryPredicate);
  return paginateFilteredRecords(matched, {
    resource: options.resource,
    limit,
    cursor,
    fingerprint,
  });
}

export function createFitnessWorkoutAdapter() {
  const crud = createContentAdapter({
    resource: "fitness",
    contentType: FITNESS_WORKOUT,
  });

  return {
    ...crud,
    async list(ctx: ContentActionContext) {
      const filters = parseDeclaredFilters(ctx.query, [
        "activity",
        "from",
        "to",
        "search",
      ]);
      const activity = parseEnumFilter(
        "activity",
        filters.activity,
        ACTIVITY_KEYS,
      );
      const { from, to } = parseDateBounds(filters);

      const extraFilter: Record<string, unknown> = {};
      if (activity) extraFilter["payload.activity"] = activity;
      const dateRange = dateRangeFilter(from, to);
      if (dateRange) extraFilter["payload.date"] = dateRange;

      return listFitnessRecords(ctx, {
        resource: "fitness",
        contentType: FITNESS_WORKOUT,
        filters,
        extraFilter,
        inMemoryPredicate: filters.search
          ? (record) => {
              const payload = (record.payload ?? {}) as Record<string, unknown>;
              const exercises = Array.isArray(payload.exercises)
                ? payload.exercises
                : [];
              const exerciseNames = exercises.map((entry) =>
                entry && typeof entry === "object" && "name" in entry
                  ? (entry as { name?: unknown }).name
                  : undefined,
              );
              return matchesSearchFields(
                [payload.title, payload.notes, ...exerciseNames],
                filters.search,
              );
            }
          : undefined,
      });
    },
  };
}

export function createFitnessBcaAdapter() {
  const crud = createContentAdapter({
    resource: "fitness.bca",
    contentType: FITNESS_BCA,
  });

  return {
    ...crud,
    async list(ctx: ContentActionContext) {
      const filters = parseDeclaredFilters(ctx.query, [
        "device",
        "from",
        "to",
        "search",
      ]);
      const { from, to } = parseDateBounds(filters);

      const extraFilter: Record<string, unknown> = {};
      const dateRange = dateRangeFilter(from, to);
      if (dateRange) extraFilter["payload.date"] = dateRange;

      const deviceNeedle = filters.device?.trim().toLocaleLowerCase("en-US");
      const needsScan = Boolean(deviceNeedle || filters.search);

      return listFitnessRecords(ctx, {
        resource: "fitness.bca",
        contentType: FITNESS_BCA,
        filters,
        extraFilter,
        inMemoryPredicate: needsScan
          ? (record) => {
              const payload = (record.payload ?? {}) as Record<string, unknown>;
              if (deviceNeedle) {
                const dev =
                  typeof payload.device === "string"
                    ? payload.device.trim().toLocaleLowerCase("en-US")
                    : "";
                if (dev !== deviceNeedle) return false;
              }
              const customMetrics = Array.isArray(payload.custom_metrics)
                ? payload.custom_metrics
                : [];
              const metricLabels = customMetrics.map((entry) =>
                entry && typeof entry === "object" && "label" in entry
                  ? (entry as { label?: unknown }).label
                  : undefined,
              );
              return matchesSearchFields(
                [payload.device, payload.notes, ...metricLabels],
                filters.search,
              );
            }
          : undefined,
      });
    },
  };
}

export function createFitnessWeighInAdapter() {
  const crud = createContentAdapter({
    resource: "fitness.weigh-ins",
    contentType: FITNESS_WEIGH_IN,
  });

  return {
    ...crud,
    async list(ctx: ContentActionContext) {
      const filters = parseDeclaredFilters(ctx.query, ["from", "to", "search"]);
      const { from, to } = parseDateBounds(filters);

      const extraFilter: Record<string, unknown> = {};
      const dateRange = dateRangeFilter(from, to);
      if (dateRange) extraFilter["payload.date"] = dateRange;

      return listFitnessRecords(ctx, {
        resource: "fitness.weigh-ins",
        contentType: FITNESS_WEIGH_IN,
        filters,
        extraFilter,
        inMemoryPredicate: filters.search
          ? (record) => {
              const payload = (record.payload ?? {}) as Record<string, unknown>;
              return matchesSearchFields([payload.notes], filters.search);
            }
          : undefined,
      });
    },
  };
}
