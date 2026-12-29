import { TodoSchema } from "@/lib/schemas";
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
  CliDateInputSchema,
  createContentAdapter,
  matchesSearchFields,
  normalizeCliDate,
  paginateFilteredRecords,
  parseBooleanFilter,
  parseDeclaredFilters,
  withNormalizedId,
  type ContentActionContext,
} from "./content";

const TODO_PRIORITIES = ["high", "medium", "low"] as const;

export const TodoCreateInputSchema = TodoSchema.extend({
  due_date: CliDateInputSchema.optional(),
  completed_at: CliDateInputSchema.optional(),
}).strict();

export const TodoUpdateInputSchema = TodoCreateInputSchema.partial()
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to update.",
  );

function normalizeTodoInput(input: Record<string, unknown>) {
  const next = { ...input };
  if (typeof next.due_date === "string") {
    next.due_date = normalizeCliDate(next.due_date);
  }
  if (typeof next.completed_at === "string") {
    next.completed_at = normalizeCliDate(next.completed_at);
  }
  if (next.completed === true && next.completed_at === undefined) {
    next.completed_at = new Date().toISOString();
  }
  return next;
}

export function createTodoAdapter() {
  const crud = createContentAdapter({
    resource: "todo",
    contentType: "todo",
  });

  return {
    ...crud,
    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, [
        "completed",
        "priority",
        "from",
        "to",
        "search",
      ]);
      const completed = parseBooleanFilter("completed", filters.completed);
      if (
        filters.priority &&
        !TODO_PRIORITIES.includes(
          filters.priority as (typeof TODO_PRIORITIES)[number],
        )
      ) {
        throw CliErrors.invalidInput(
          `priority must be one of: ${TODO_PRIORITIES.join(", ")}.`,
        );
      }
      const fromBound = filters.from
        ? normalizeCliDate(filters.from, "start")
        : undefined;
      const toBound = filters.to
        ? normalizeCliDate(filters.to, "end")
        : undefined;

      const fingerprint = filterFingerprint(filters);
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(ctx.query.get("cursor") as string, "todo", fingerprint)
        : undefined;

      const extraFilter: Record<string, unknown> = {};
      if (completed !== undefined) extraFilter["payload.completed"] = completed;
      if (filters.priority) extraFilter["payload.priority"] = filters.priority;

      if (!fromBound && !toBound && !filters.search) {
        const { records, nextCursor } = await fetchContentPage(ctx.db, {
          resource: "todo",
          moduleType: "todo",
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
        .find({ module_type: "todo", ...extraFilter })
        .toArray()) as ContentRecord[];
      const matched = all.filter((record) => {
        const payload = (record.payload ?? {}) as Record<string, unknown>;
        if (fromBound || toBound) {
          const due =
            typeof payload.due_date === "string" ? payload.due_date : null;
          if (!due) return false;
          if (fromBound && due < fromBound) return false;
          if (toBound && due > toBound) return false;
        }
        return matchesSearchFields(
          [payload.title, payload.notes],
          filters.search,
        );
      });
      return paginateFilteredRecords(matched, {
        resource: "todo",
        limit,
        cursor,
        fingerprint,
      });
    },

    async create(ctx: ContentActionContext) {
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        return crud.create(ctx);
      }
      return crud.create({
        ...ctx,
        body: { ...ctx.body, input: normalizeTodoInput(input) },
      });
    },

    async update(ctx: ContentActionContext) {
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        return crud.update(ctx);
      }
      return crud.update({
        ...ctx,
        body: { ...ctx.body, input: normalizeTodoInput(input) },
      });
    },
  };
}
