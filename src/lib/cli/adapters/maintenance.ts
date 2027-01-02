import { z } from "zod";
import { MaintenanceTaskSchema } from "@/lib/schemas";
import { CliErrors, zodDetails } from "../errors";
import {
  decodeCursor,
  fetchContentPage,
  filterFingerprint,
  parseLimit,
  projectRecord,
  type ContentRecord,
} from "../version";
import {
  CliDateInputSchema,
  createContentAdapter,
  hasMatchingTag,
  matchesSearchFields,
  normalizeCliDate,
  paginateFilteredRecords,
  parseBooleanFilter,
  parseDeclaredFilters,
  withNormalizedId,
  type ContentActionContext,
} from "./content";
import { addMonths, computeStatus } from "@/modules/maintenance/helpers";
import type { MaintenancePayload } from "@/modules/maintenance/types";

const MAINTENANCE_CATEGORIES = [
  "home",
  "appliance",
  "vehicle",
  "electronics",
  "plumbing",
  "electrical",
  "hvac",
  "garden",
  "cleaning",
  "insurance",
  "subscription",
  "other",
] as const;
const MAINTENANCE_SERVICE_TYPES = ["self", "managed"] as const;
const MAINTENANCE_PRIORITIES = ["high", "medium", "low"] as const;
const MAINTENANCE_STATUSES = [
  "upcoming",
  "overdue",
  "completed",
  "skipped",
] as const;

export const MaintenanceCreateInputSchema = MaintenanceTaskSchema.strict();

export const MaintenanceUpdateInputSchema = MaintenanceTaskSchema.partial()
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to update.",
  );

export const MaintenanceCompletionSchema = z
  .object({
    completed_at: CliDateInputSchema.optional(),
    cost: z.number().min(0).optional(),
    vendor: z.string().trim().max(200).optional(),
    notes: z.string().trim().max(2000).optional(),
  })
  .strict();

export const MaintenanceScheduleSchema = z
  .object({
    cursor: z.string().trim().min(1).max(512).optional(),
    limit: z.number().int().min(1).max(100).optional(),
  })
  .strict();

export function createMaintenanceAdapter() {
  const crud = createContentAdapter({
    resource: "maintenance",
    contentType: "maintenance_task",
  });
  return {
    ...crud,
    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, [
        "status",
        "category",
        "priority",
        "service_type",
        "recurring",
        "tag",
        "search",
      ]);
      if (
        filters.status &&
        !MAINTENANCE_STATUSES.includes(
          filters.status as (typeof MAINTENANCE_STATUSES)[number],
        )
      ) {
        throw CliErrors.invalidInput(
          `status must be one of: ${MAINTENANCE_STATUSES.join(", ")}.`,
        );
      }
      if (
        filters.category &&
        !MAINTENANCE_CATEGORIES.includes(
          filters.category as (typeof MAINTENANCE_CATEGORIES)[number],
        )
      ) {
        throw CliErrors.invalidInput(
          `category must be one of: ${MAINTENANCE_CATEGORIES.join(", ")}.`,
        );
      }
      if (
        filters.priority &&
        !MAINTENANCE_PRIORITIES.includes(
          filters.priority as (typeof MAINTENANCE_PRIORITIES)[number],
        )
      ) {
        throw CliErrors.invalidInput(
          `priority must be one of: ${MAINTENANCE_PRIORITIES.join(", ")}.`,
        );
      }
      if (
        filters.service_type &&
        !MAINTENANCE_SERVICE_TYPES.includes(
          filters.service_type as (typeof MAINTENANCE_SERVICE_TYPES)[number],
        )
      ) {
        throw CliErrors.invalidInput(
          `service_type must be one of: ${MAINTENANCE_SERVICE_TYPES.join(", ")}.`,
        );
      }
      const recurring = parseBooleanFilter("recurring", filters.recurring);

      const fingerprint = filterFingerprint(filters);
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(
            ctx.query.get("cursor") as string,
            "maintenance",
            fingerprint,
          )
        : undefined;

      const extraFilter: Record<string, unknown> = {};
      if (filters.status) extraFilter["payload.status"] = filters.status;
      if (filters.category) extraFilter["payload.category"] = filters.category;
      if (filters.priority) extraFilter["payload.priority"] = filters.priority;
      if (filters.service_type) {
        extraFilter["payload.service_type"] = filters.service_type;
      }
      if (recurring !== undefined) {
        extraFilter["payload.is_recurring"] = recurring;
      }

      if (!filters.tag && !filters.search) {
        const { records, nextCursor } = await fetchContentPage(ctx.db, {
          resource: "maintenance",
          moduleType: "maintenance_task",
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
        .find({ module_type: "maintenance_task", ...extraFilter })
        .toArray()) as ContentRecord[];
      const matched = all.filter((record) => {
        const payload = (record.payload ?? {}) as Record<string, unknown>;
        const tags = Array.isArray(payload.tags) ? payload.tags : [];
        if (!hasMatchingTag(tags, filters.tag)) return false;
        return matchesSearchFields(
          [
            payload.name,
            payload.description,
            payload.category,
            payload.notes,
            ...tags,
          ],
          filters.search,
        );
      });
      return paginateFilteredRecords(matched, {
        resource: "maintenance",
        limit,
        cursor,
        fingerprint,
      });
    },

    async create(ctx: ContentActionContext) {
      const parsed = MaintenanceTaskSchema.safeParse(ctx.body?.input);
      if (!parsed.success)
        throw CliErrors.validationFailed(
          "Payload failed schema validation.",
          zodDetails(parsed.error),
        );
      const payload = parsed.data;
      if (
        payload.is_recurring &&
        payload.frequency_months &&
        payload.last_completed
      )
        payload.next_due = addMonths(
          payload.last_completed,
          payload.frequency_months,
        );
      if (payload.service_type === "self") payload.estimated_cost = undefined;
      if (payload.last_completed && payload.history.length === 0)
        payload.history = [
          {
            id: crypto.randomUUID(),
            completed_at: new Date(payload.last_completed).toISOString(),
          },
        ];
      return crud.create({ ...ctx, body: { ...ctx.body, input: payload } });
    },
    async update(ctx: ContentActionContext) {
      const input = ctx.body?.input;
      if (!input || Object.keys(input).length === 0) return crud.update(ctx);
      const current = await crud.get(ctx);
      const merged = {
        ...(current.data.payload as Record<string, unknown>),
        ...input,
      };
      const parsed = MaintenanceTaskSchema.safeParse(merged);
      if (!parsed.success) return crud.update(ctx);
      const payload = parsed.data;
      const adjusted = { ...input };
      if (
        payload.is_recurring &&
        payload.frequency_months &&
        payload.last_completed
      )
        adjusted.next_due = addMonths(
          payload.last_completed,
          payload.frequency_months,
        );
      if (payload.service_type === "self") adjusted.estimated_cost = undefined;
      return crud.update({ ...ctx, body: { ...ctx.body, input: adjusted } });
    },
    async "log-completion"(ctx: ContentActionContext) {
      const parsed = MaintenanceCompletionSchema.safeParse(
        ctx.body?.input ?? {},
      );
      if (!parsed.success)
        throw CliErrors.validationFailed(
          "Completion failed schema validation.",
          zodDetails(parsed.error),
        );
      const current = await crud.get(ctx);
      const payload = current.data.payload as MaintenancePayload;
      const completedAt = parsed.data.completed_at
        ? normalizeCliDate(parsed.data.completed_at)
        : new Date().toISOString();
      return crud.update({
        ...ctx,
        body: {
          version: ctx.body?.version,
          input: {
            last_completed: completedAt,
            next_due:
              payload.is_recurring && payload.frequency_months
                ? addMonths(completedAt, payload.frequency_months)
                : payload.next_due,
            status: payload.is_recurring ? "upcoming" : "completed",
            history: [
              ...payload.history,
              {
                id: crypto.randomUUID(),
                ...parsed.data,
                completed_at: completedAt,
              },
            ],
          },
        },
      });
    },
    async "due-schedule"(ctx: ContentActionContext) {
      const parsed = MaintenanceScheduleSchema.safeParse(ctx.body?.input ?? {});
      if (!parsed.success)
        throw CliErrors.validationFailed(
          "Schedule input failed schema validation.",
          zodDetails(parsed.error),
        );
      const query = new URLSearchParams();
      if (parsed.data.cursor) query.set("cursor", parsed.data.cursor);
      if (parsed.data.limit) query.set("limit", String(parsed.data.limit));
      const result = await crud.list({ ...ctx, query });
      const now = new Date();
      return {
        ...result,
        data: result.data.map((record) => ({
          ...record,
          effective_status: computeStatus(
            record.payload as MaintenancePayload,
            now,
          ),
        })),
      };
    },
  };
}
