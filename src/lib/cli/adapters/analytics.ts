/**
 * Analytics CLI adapter (`metric`, stored in Mongo `metrics` collection).
 */

import { ObjectId } from "mongodb";
import { z } from "zod";
import { MetricEventSchema } from "@/lib/schemas";
import { CliErrors, zodDetails } from "../errors";
import {
  contentIdValid,
  decodeCursor,
  encodeCursor,
  filterFingerprint,
  parseLimit,
  recordVersion,
  stripUndefinedDeep,
  versionFormatValid,
} from "../version";
import {
  docIdString,
  matchesSearchFields,
  normalizeCliDate,
  parseBooleanFilter,
  parseDeclaredFilters,
  parseEnumFilter,
  type ContentActionContext,
} from "./content";

const DEVICE_TYPES = ["mobile", "tablet", "desktop", "unknown"] as const;

export const AnalyticsCreateInputSchema = MetricEventSchema.strict();

export const AnalyticsUpdateInputSchema = MetricEventSchema.partial()
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to update.",
  );

export const AnalyticsSummaryInputSchema = z
  .object({
    days: z.number().int().min(1).max(365).default(30),
    module: z.string().trim().min(1).max(100).optional(),
    include_admin: z.boolean().default(true),
  })
  .strict();

interface MetricDoc {
  source?: string;
  _id: ObjectId | string;
  path?: string;
  module?: string;
  action?: string;
  label?: string | null;
  value?: number | null;
  metadata?: Record<string, unknown>;
  referrer?: string | null;
  device_type?: string;
  is_admin?: boolean;
  session_id?: string;
  timestamp?: string;
}

function metricEnvelopeParts(doc: MetricDoc) {
  const ts =
    typeof doc.timestamp === "string" && doc.timestamp
      ? doc.timestamp
      : new Date(0).toISOString();
  const payload = stripUndefinedDeep({
    path: doc.path ?? "/",
    module: doc.module ?? "core",
    action: doc.action ?? "view",
    label: doc.label,
    value: doc.value,
    metadata: doc.metadata ?? {},
    referrer: doc.referrer,
    device_type: doc.device_type ?? "unknown",
    is_admin: Boolean(doc.is_admin),
    session_id: doc.session_id,
    timestamp: ts,
  });
  const isPublic = !Boolean(doc.is_admin);
  return { ts, payload, isPublic };
}

function projectMetric(doc: MetricDoc) {
  const { ts, payload, isPublic } = metricEnvelopeParts(doc);
  return {
    id: docIdString(doc._id),
    version: recordVersion({
      payload,
      is_public: isPublic,
      created_at: ts,
      updated_at: ts,
    }),
    is_public: isPublic,
    created_at: ts,
    updated_at: ts,
    payload,
  };
}

async function loadMetric(
  db: ContentActionContext["db"],
  id: string | undefined,
) {
  if (!id || !contentIdValid(id)) {
    throw CliErrors.invalidInput("A 24-hex record id is required.");
  }
  const doc = (await db
    .collection("metrics")
    .findOne({ _id: new ObjectId(id) })) as MetricDoc | null;
  if (!doc) {
    throw CliErrors.recordNotFound("analytics", "Metric event not found.");
  }
  return doc;
}

export function createAnalyticsAdapter() {
  return {
    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, [
        "module",
        "action",
        "device_type",
        "is_admin",
        "from",
        "to",
        "search",
      ]);
      const deviceType = parseEnumFilter(
        "device_type",
        filters.device_type,
        DEVICE_TYPES,
      );
      const isAdmin = parseBooleanFilter("is_admin", filters.is_admin);
      const fromBound = filters.from
        ? normalizeCliDate(filters.from, "start")
        : undefined;
      const toBound = filters.to
        ? normalizeCliDate(filters.to, "end")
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
            "analytics",
            fingerprint,
          )
        : undefined;

      const queryFilter: Record<string, unknown> = {};
      if (filters.module) queryFilter.module = filters.module;
      if (filters.action) queryFilter.action = filters.action;
      if (deviceType) queryFilter.device_type = deviceType;
      if (isAdmin !== undefined) queryFilter.is_admin = isAdmin;
      if (fromBound || toBound) {
        const range: Record<string, string> = {};
        if (fromBound) range.$gte = fromBound;
        if (toBound) range.$lte = toBound;
        queryFilter.timestamp = range;
      }

      const all = (await ctx.db
        .collection("metrics")
        .find(queryFilter)
        .toArray()) as MetricDoc[];

      const filtered = all.filter((doc) =>
        filters.search
          ? matchesSearchFields(
              [doc.path, doc.module, doc.action, doc.label, doc.referrer],
              filters.search,
            )
          : true,
      );
      const sorted = [...filtered].sort((a, b) =>
        docIdString(b._id).localeCompare(docIdString(a._id)),
      );
      const afterCursor = cursor
        ? sorted.filter((doc) => docIdString(doc._id) < cursor.k)
        : sorted;
      const page = afterCursor.slice(0, limit);
      const hasMore = afterCursor.length > limit;
      const nextCursor =
        hasMore && page.length > 0
          ? encodeCursor({
              v: 1,
              r: "analytics",
              k: docIdString(page[page.length - 1]._id),
              f: fingerprint,
            })
          : null;

      return {
        data: page.map(projectMetric),
        nextCursor,
      };
    },

    async get(ctx: ContentActionContext) {
      const doc = await loadMetric(ctx.db, ctx.id);
      return { data: projectMetric(doc) };
    },

    async create(ctx: ContentActionContext) {
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw CliErrors.invalidInput(
          "A JSON body with an `input` object is required.",
        );
      }
      const parsed = AnalyticsCreateInputSchema.safeParse(input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Metric event failed validation.",
          zodDetails(parsed.error),
        );
      }
      const now = new Date().toISOString();
      const doc = {
        ...stripUndefinedDeep(parsed.data),
        timestamp: now,
      };
      const res = await ctx.db.collection("metrics").insertOne(doc as never);
      return {
        data: projectMetric({ _id: res.insertedId, ...doc } as MetricDoc),
        status: 201,
      };
    },

    async update(ctx: ContentActionContext) {
      const doc = await loadMetric(ctx.db, ctx.id);
      if (!versionFormatValid(ctx.body?.version)) {
        throw CliErrors.invalidInput(
          "An observed `version` token is required for updates.",
        );
      }
      const currentProjected = projectMetric(doc);
      if (currentProjected.version !== ctx.body?.version) {
        throw CliErrors.conflict(
          "The metric changed since it was observed. Get the current record and retry.",
        );
      }
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw CliErrors.invalidInput(
          "A JSON body with an `input` object is required.",
        );
      }
      const parsedPartial = AnalyticsUpdateInputSchema.safeParse(input);
      if (!parsedPartial.success) {
        throw CliErrors.validationFailed(
          "Metric update failed validation.",
          zodDetails(parsedPartial.error),
        );
      }

      const mergedCandidate = {
        path: doc.path ?? "/",
        module: doc.module ?? "core",
        action: doc.action ?? "view",
        label: doc.label,
        value: doc.value,
        metadata: doc.metadata ?? {},
        referrer: doc.referrer,
        device_type: doc.device_type ?? "unknown",
        is_admin: Boolean(doc.is_admin),
        ...parsedPartial.data,
      };
      const verified = MetricEventSchema.safeParse(mergedCandidate);
      if (!verified.success) {
        throw CliErrors.validationFailed(
          "Merged metric failed schema validation.",
          zodDetails(verified.error),
        );
      }
      const nextFields = {
        ...stripUndefinedDeep(verified.data),
        timestamp: new Date().toISOString(),
      };
      const updated = await ctx.db
        .collection<MetricDoc>("metrics")
        .findOneAndUpdate(
          { _id: doc._id, timestamp: doc.timestamp },
          { $set: nextFields },
          { returnDocument: "after" },
        );
      if (!updated) {
        throw CliErrors.conflict(
          "The metric changed since it was observed. Get the current record and retry.",
        );
      }
      return { data: projectMetric(updated as MetricDoc) };
    },

    async delete(ctx: ContentActionContext) {
      const doc = await loadMetric(ctx.db, ctx.id);
      if (!versionFormatValid(ctx.body?.version)) {
        throw CliErrors.invalidInput(
          "An observed `version` token is required for deletes.",
        );
      }
      if (projectMetric(doc).version !== ctx.body?.version) {
        throw CliErrors.conflict(
          "The metric changed since it was observed. Get the current record and retry.",
        );
      }
      const deleted = await ctx.db
        .collection<MetricDoc>("metrics")
        .findOneAndDelete({ _id: doc._id, timestamp: doc.timestamp });
      if (!deleted) {
        throw CliErrors.conflict(
          "The metric changed since it was observed. Get the current record and retry.",
        );
      }
      return { data: { id: ctx.id, deleted: true } };
    },

    async summary(ctx: ContentActionContext) {
      const parsed = AnalyticsSummaryInputSchema.safeParse(
        ctx.body?.input ?? {},
      );
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Analytics summary filter failed validation.",
          zodDetails(parsed.error),
        );
      }
      const { days, module: moduleFilter, include_admin } = parsed.data;
      const now = new Date();
      const since = new Date(now.getTime() - days * 86_400_000).toISOString();
      const todayKey = now.toISOString().slice(0, 10);
      const yesterdayKey = new Date(now.getTime() - 86_400_000)
        .toISOString()
        .slice(0, 10);

      const query: Record<string, unknown> = { timestamp: { $gte: since } };
      if (moduleFilter) query.module = moduleFilter;
      if (!include_admin) query.is_admin = false;

      const docs = (await ctx.db
        .collection("metrics")
        .find(query)
        .toArray()) as MetricDoc[];

      const sessions = new Set<string>();
      const byModule = new Map<string, number>();
      const byPath = new Map<string, number>();
      const byDevice = new Map<string, number>();
      const byAction = new Map<string, number>();
      let todayCount = 0;
      let yesterdayCount = 0;

      for (const d of docs) {
        if (d.session_id) sessions.add(d.session_id);
        const mod = d.module ?? "core";
        byModule.set(mod, (byModule.get(mod) ?? 0) + 1);
        if (d.source !== "cli" && d.source !== "api") {
          const path = d.path ?? "/";
          byPath.set(path, (byPath.get(path) ?? 0) + 1);
          const dev = d.device_type ?? "unknown";
          byDevice.set(dev, (byDevice.get(dev) ?? 0) + 1);
        }
        const act = d.action ?? "view";
        byAction.set(act, (byAction.get(act) ?? 0) + 1);
        const day =
          typeof d.timestamp === "string" ? d.timestamp.slice(0, 10) : "";
        if (day === todayKey) todayCount += 1;
        else if (day === yesterdayKey) yesterdayCount += 1;
      }

      const topSorted = (m: Map<string, number>) =>
        [...m.entries()]
          .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
          .slice(0, 10)
          .map(([name, count]) => ({ name, count }));

      return {
        data: {
          days,
          totalEvents: docs.length,
          uniqueSessions: sessions.size,
          todayCount,
          yesterdayCount,
          topModules: topSorted(byModule),
          topPaths: topSorted(byPath),
          devices: Object.fromEntries(byDevice),
          byAction: Object.fromEntries(byAction),
        },
      };
    },
  };
}
