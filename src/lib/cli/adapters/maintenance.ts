import { z } from "zod";
import { MaintenanceTaskSchema } from "@/lib/schemas";
import { CliErrors, zodDetails } from "../errors";
import { createContentAdapter, type ContentActionContext } from "./content";
import { addMonths, computeStatus } from "@/modules/maintenance/helpers";
import type { MaintenancePayload } from "@/modules/maintenance/types";

export const MaintenanceCompletionSchema = z
  .object({
    completed_at: z.string().datetime().optional(),
    cost: z.number().min(0).optional(),
    vendor: z.string().trim().max(200).optional(),
    notes: z.string().trim().max(2000).optional(),
  })
  .strict();

export const MaintenanceScheduleSchema = z
  .object({
    cursor: z.string().optional(),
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
      const completedAt = parsed.data.completed_at ?? new Date().toISOString();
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
