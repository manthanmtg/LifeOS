import { ObjectId, type Db } from "mongodb";
import { z } from "zod";
import { RainAreaSchema, RainEntrySchema } from "@/lib/schemas";
import { CliErrors, zodDetails } from "../errors";
import {
  contentIdValid,
  decodeCursor,
  encodeCursor,
  fetchContentPage,
  filterFingerprint,
  parseLimit,
  projectRecord,
  subdocumentVersion,
  versionFormatValid,
  type ContentRecord,
  type CursorPayload,
} from "../version";
import {
  createContentAdapter,
  parseDeclaredFilters,
  type ContentActionContext,
} from "./content";
import {
  buildRainAnalytics,
  CONVERSION_TO_MM,
  DEFAULT_RAIN_SETTINGS,
} from "@/modules/rain-tracker/utils";
import type { RainEntry } from "@/modules/rain-tracker/types";

const CALENDAR_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const RAIN_SOURCES = ["manual", "sensor", "imported"] as const;

function parseCalendarDate(value: string): string {
  const probe = new Date(`${value}T00:00:00.000Z`);
  if (
    Number.isNaN(probe.getTime()) ||
    probe.toISOString().slice(0, 10) !== value
  ) {
    throw CliErrors.invalidInput(`"${value}" is not a real calendar date.`);
  }
  return value;
}

/** Normalize a CLI date (`YYYY-MM-DD` or ISO datetime with offset) to ISO UTC. */
function normalizeRainDate(
  value: string,
  edge: "start" | "end" = "start",
): string {
  const trimmed = value.trim();
  if (CALENDAR_DATE_RE.test(trimmed)) {
    parseCalendarDate(trimmed);
    return edge === "end"
      ? `${trimmed}T23:59:59.999Z`
      : `${trimmed}T00:00:00.000Z`;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime()) || !/Z$|[+-]\d{2}:\d{2}$/.test(trimmed)) {
    throw CliErrors.invalidInput(
      `"${value}" must be YYYY-MM-DD or an ISO datetime with an offset.`,
    );
  }
  return parsed.toISOString();
}

const RainDateInputSchema = z
  .string()
  .trim()
  .refine((value) => {
    if (CALENDAR_DATE_RE.test(value)) {
      const probe = new Date(`${value}T00:00:00.000Z`);
      return (
        !Number.isNaN(probe.getTime()) &&
        probe.toISOString().slice(0, 10) === value
      );
    }
    return (
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value) &&
      /Z$|[+-]\d{2}:\d{2}$/.test(value) &&
      !Number.isNaN(new Date(value).getTime())
    );
  }, "Use YYYY-MM-DD or an ISO datetime with an offset.");

type UnwrapOptionalAndDefault<T> =
  T extends z.ZodOptional<infer Inner>
    ? UnwrapOptionalAndDefault<Inner>
    : T extends z.ZodDefault<infer Inner>
      ? UnwrapOptionalAndDefault<Inner>
      : T extends z.ZodType
        ? T
        : never;

// Unwrap ZodOptional/ZodDefault before marking fields optional so Zod v4 does
// not inject defaults (like `is_active: true`, `rainfall_unit: "mm"`, or
// `source: "manual"`) for omitted keys during partial updates.
function partialWithoutDefaults<Shape extends z.ZodRawShape>(
  schema: z.ZodObject<Shape>,
) {
  const shape = Object.fromEntries(
    Object.entries(schema.shape).map(([key, field]) => {
      let inner: unknown = field;
      while (inner instanceof z.ZodOptional || inner instanceof z.ZodDefault) {
        inner = inner.unwrap();
      }
      return [key, (inner as z.ZodType).optional()];
    }),
  ) as unknown as {
    [K in keyof Shape]: z.ZodOptional<UnwrapOptionalAndDefault<Shape[K]>>;
  };

  return z.object(shape).strict();
}

export const RainAreaCreateInputSchema = RainAreaSchema.strict();

export const RainAreaUpdateInputSchema = partialWithoutDefaults(
  RainAreaSchema,
).refine(
  (value) => Object.keys(value).length > 0,
  "Provide at least one field to update.",
);

export const RainEntryCreateInputSchema = RainEntrySchema.extend({
  date: RainDateInputSchema,
}).strict();

export const RainEntryUpdateInputSchema = partialWithoutDefaults(
  RainEntryCreateInputSchema,
).refine(
  (value) => Object.keys(value).length > 0,
  "Provide at least one field to update.",
);

export const RainAnalyticsInputSchema = z
  .object({
    area_id: RainEntrySchema.shape.area_id,
    from: RainDateInputSchema.optional(),
    to: RainDateInputSchema.optional(),
    unit: z.enum(["mm", "cm", "in", "in-cents", "cents"]).default("mm"),
  })
  .strict();

export const RainSettingsInputSchema = z
  .object({
    defaultUnit: z.enum(["mm", "cm", "in", "in-cents", "cents"]).optional(),
    chartType: z.enum(["bar", "area"]).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0);

function docIdString(rawId: unknown): string {
  if (typeof rawId === "string") return rawId;
  if (rawId instanceof ObjectId) return rawId.toHexString();
  if (
    typeof rawId === "object" &&
    rawId !== null &&
    "buffer" in rawId &&
    (rawId as { buffer: unknown }).buffer instanceof Uint8Array
  ) {
    return new ObjectId((rawId as { buffer: Uint8Array }).buffer).toHexString();
  }
  return String(rawId);
}

function withNormalizedId(record: ContentRecord): ContentRecord {
  const idStr = docIdString(record._id);
  return contentIdValid(idStr)
    ? { ...record, _id: new ObjectId(idStr) }
    : record;
}

function paginateMatchedRecords(
  records: ContentRecord[],
  options: {
    resource: string;
    limit: number;
    cursor?: CursorPayload;
    fingerprint: string;
  },
) {
  const sorted = [...records]
    .map(withNormalizedId)
    .sort((a, b) => docIdString(b._id).localeCompare(docIdString(a._id)));
  const afterCursor = options.cursor
    ? sorted.filter((record) => docIdString(record._id) < options.cursor!.k)
    : sorted;
  const page = afterCursor.slice(0, options.limit);
  const hasMore = afterCursor.length > options.limit;
  const nextCursor =
    hasMore && page.length > 0
      ? encodeCursor({
          v: 1,
          r: options.resource,
          k: docIdString(page[page.length - 1]._id),
          f: options.fingerprint,
        })
      : null;
  return {
    data: page.map(projectRecord),
    nextCursor,
  };
}

async function listFilteredContent(
  db: Db,
  options: {
    resource: string;
    moduleType: string;
    limit: number;
    cursor?: CursorPayload;
    fingerprint: string;
    extraFilter: Record<string, unknown>;
    search?: string;
    searchFields: (payload: Record<string, unknown>) => unknown[];
  },
) {
  if (!options.search) {
    const { records, nextCursor } = await fetchContentPage(db, {
      resource: options.resource,
      moduleType: options.moduleType,
      limit: options.limit,
      cursor: options.cursor,
      fingerprint: options.fingerprint,
      extraFilter: options.extraFilter,
    });
    return {
      data: records.map((record) => projectRecord(withNormalizedId(record))),
      nextCursor,
    };
  }

  const needle = options.search.trim().toLocaleLowerCase("en-US");
  const all = (await db
    .collection<ContentRecord>("content")
    .find({ module_type: options.moduleType, ...options.extraFilter })
    .toArray()) as ContentRecord[];
  const matched = all.filter((record) => {
    const payload = (record.payload ?? {}) as Record<string, unknown>;
    return options
      .searchFields(payload)
      .some(
        (field) =>
          typeof field === "string" &&
          field.toLocaleLowerCase("en-US").includes(needle),
      );
  });
  return paginateMatchedRecords(matched, {
    resource: options.resource,
    limit: options.limit,
    cursor: options.cursor,
    fingerprint: options.fingerprint,
  });
}

export function createRainAdapter() {
  const crud = createContentAdapter({
    resource: "rain-tracker",
    contentType: "rain_area",
  });
  return {
    ...crud,
    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, ["active", "search"]);
      if (
        filters.active &&
        filters.active !== "true" &&
        filters.active !== "false"
      ) {
        throw CliErrors.invalidInput('active must be "true" or "false".');
      }
      const fingerprint = filterFingerprint(filters);
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(
            ctx.query.get("cursor") as string,
            "rain-tracker",
            fingerprint,
          )
        : undefined;
      const extraFilter: Record<string, unknown> = {};
      if (filters.active) {
        extraFilter["payload.is_active"] = filters.active === "true";
      }
      return listFilteredContent(ctx.db, {
        resource: "rain-tracker",
        moduleType: "rain_area",
        limit,
        cursor,
        fingerprint,
        extraFilter,
        search: filters.search,
        searchFields: (payload) => [
          payload.name,
          payload.location,
          payload.description,
        ],
      });
    },
    async analytics(ctx: ContentActionContext) {
      const parsed = RainAnalyticsInputSchema.safeParse(ctx.body?.input);
      if (!parsed.success)
        throw CliErrors.validationFailed(
          "Analytics input failed validation.",
          zodDetails(parsed.error),
        );
      const { area_id, from: rawFrom, to: rawTo, unit } = parsed.data;
      const from = rawFrom ? normalizeRainDate(rawFrom, "start") : undefined;
      const to = rawTo ? normalizeRainDate(rawTo, "end") : undefined;
      if (from && to && from > to)
        throw CliErrors.invalidInput(
          "The start date must not be after the end date.",
        );
      await crud.get({ ...ctx, id: area_id });
      const docs = await ctx.db
        .collection("content")
        .find({ module_type: "rain_entry", "payload.area_id": area_id })
        .toArray();
      const entries = docs
        .filter(
          (d) =>
            (!from || d.payload.date >= from) && (!to || d.payload.date <= to),
        )
        .map((d) => ({ ...d, _id: String(d._id) })) as unknown as RainEntry[];
      return {
        data: { area_id, unit, ...buildRainAnalytics(entries, area_id, unit) },
      };
    },
    async "settings-get"(ctx: ContentActionContext) {
      const doc = await ctx.db
        .collection<{
          _id: string;
          rainTrackerSettings?: Record<string, unknown>;
        }>("system")
        .findOne({ _id: "global" });
      const raw = doc?.rainTrackerSettings;
      return {
        data: {
          version: subdocumentVersion(raw),
          settings: { ...DEFAULT_RAIN_SETTINGS, ...raw },
        },
      };
    },
    async "settings-update"(ctx: ContentActionContext) {
      if (!versionFormatValid(ctx.body?.version))
        throw CliErrors.invalidInput(
          "An observed `version` token is required for updates.",
        );
      const parsed = RainSettingsInputSchema.safeParse(ctx.body?.input);
      if (!parsed.success)
        throw CliErrors.validationFailed(
          "Settings update failed validation.",
          zodDetails(parsed.error),
        );
      const collection = ctx.db.collection<{
        _id: string;
        rainTrackerSettings?: Record<string, unknown>;
      }>("system");
      const doc = await collection.findOne({ _id: "global" });
      const raw = doc?.rainTrackerSettings;
      if (subdocumentVersion(raw) !== ctx.body?.version)
        throw CliErrors.conflict(
          "Settings changed; read them again and retry.",
        );
      const settings = { ...DEFAULT_RAIN_SETTINGS, ...raw, ...parsed.data };
      const updated = await collection.findOneAndUpdate(
        { _id: "global", rainTrackerSettings: raw },
        { $set: { rainTrackerSettings: settings } },
        { returnDocument: "after" },
      );
      if (!updated)
        throw CliErrors.conflict(
          "Settings changed; read them again and retry.",
        );
      return { data: { version: subdocumentVersion(settings), settings } };
    },
  };
}

export function createRainEntryAdapter() {
  const crud = createContentAdapter({
    resource: "rain-tracker.entries",
    contentType: "rain_entry",
  });
  function normalize(input: Record<string, unknown>) {
    let next = input;
    if (typeof next.date === "string") {
      next = { ...next, date: normalizeRainDate(next.date, "start") };
    }
    const unit = next.rainfall_unit;
    if (unit === "mm" || unit === "cm" || unit === "in") {
      if (typeof next.rainfall_amount === "number")
        next = {
          ...next,
          rainfall_amount: next.rainfall_amount * CONVERSION_TO_MM[unit],
          rainfall_unit: "mm",
        };
    }
    return next;
  }
  return {
    ...crud,
    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, [
        "area_id",
        "source",
        "from",
        "to",
        "search",
      ]);
      if (
        filters.source &&
        !RAIN_SOURCES.includes(filters.source as (typeof RAIN_SOURCES)[number])
      ) {
        throw CliErrors.invalidInput(
          'source must be "manual", "sensor", or "imported".',
        );
      }
      const fromBound = filters.from
        ? normalizeRainDate(filters.from, "start")
        : undefined;
      const toBound = filters.to
        ? normalizeRainDate(filters.to, "end")
        : undefined;
      if (fromBound && toBound && fromBound > toBound) {
        throw CliErrors.invalidInput(
          "The from date must not be after the to date.",
        );
      }
      const fingerprint = filterFingerprint(filters);
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(
            ctx.query.get("cursor") as string,
            "rain-tracker.entries",
            fingerprint,
          )
        : undefined;
      const extraFilter: Record<string, unknown> = {};
      if (filters.area_id) {
        extraFilter["payload.area_id"] = filters.area_id;
      }
      if (filters.source) {
        extraFilter["payload.source"] = filters.source;
      }
      const dateRange: Record<string, string> = {};
      if (fromBound) dateRange.$gte = fromBound;
      if (toBound) dateRange.$lte = toBound;
      if (Object.keys(dateRange).length > 0) {
        extraFilter["payload.date"] = dateRange;
      }
      return listFilteredContent(ctx.db, {
        resource: "rain-tracker.entries",
        moduleType: "rain_entry",
        limit,
        cursor,
        fingerprint,
        extraFilter,
        search: filters.search,
        searchFields: (payload) => [payload.notes],
      });
    },
    async create(ctx: ContentActionContext) {
      return crud.create({
        ...ctx,
        body: ctx.body?.input
          ? { ...ctx.body, input: normalize(ctx.body.input) }
          : ctx.body,
      });
    },
    async update(ctx: ContentActionContext) {
      if (
        ctx.body?.input?.rainfall_unit &&
        ctx.body.input.rainfall_amount === undefined
      )
        throw CliErrors.invalidInput(
          "Provide rainfall_amount when changing its unit.",
        );
      return crud.update({
        ...ctx,
        body: ctx.body?.input
          ? { ...ctx.body, input: normalize(ctx.body.input) }
          : ctx.body,
      });
    },
  };
}
