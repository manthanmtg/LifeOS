import { HealthProfileSchema } from "@/lib/schemas";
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
  parseDeclaredFilters,
  withNormalizedId,
  type ContentActionContext,
} from "./content";

const HEALTH_PROFILE_TYPES = ["self", "family", "pet"] as const;

export const HealthCreateInputSchema = HealthProfileSchema.extend({
  date_of_birth: CliDateInputSchema.optional(),
}).strict();

export const HealthUpdateInputSchema = HealthCreateInputSchema.partial()
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to update.",
  );

function normalizeHealthInput(input: Record<string, unknown>) {
  if (typeof input.date_of_birth !== "string") return input;
  return {
    ...input,
    date_of_birth: normalizeCliDate(input.date_of_birth),
  };
}

function projectHealthSummary(record: ContentRecord) {
  const projected = projectRecord(withNormalizedId(record));
  const payload = (record.payload ?? {}) as Record<string, unknown>;
  return {
    ...projected,
    payload: { name: payload.name, type: payload.type },
  };
}

export function createHealthAdapter() {
  const crud = createContentAdapter({
    resource: "health",
    contentType: "health_profile",
  });

  return {
    ...crud,
    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, ["type", "search"]);
      if (
        filters.type &&
        !HEALTH_PROFILE_TYPES.includes(
          filters.type as (typeof HEALTH_PROFILE_TYPES)[number],
        )
      ) {
        throw CliErrors.invalidInput(
          `type must be one of: ${HEALTH_PROFILE_TYPES.join(", ")}.`,
        );
      }

      const fingerprint = filterFingerprint(filters);
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(ctx.query.get("cursor") as string, "health", fingerprint)
        : undefined;

      const extraFilter: Record<string, unknown> = {};
      if (filters.type) extraFilter["payload.type"] = filters.type;

      if (!filters.search) {
        const { records, nextCursor } = await fetchContentPage(ctx.db, {
          resource: "health",
          moduleType: "health_profile",
          limit,
          cursor,
          fingerprint,
          extraFilter,
        });
        return {
          data: records.map(projectHealthSummary),
          nextCursor,
        };
      }

      const all = (await ctx.db
        .collection<ContentRecord>("content")
        .find({ module_type: "health_profile", ...extraFilter })
        .toArray()) as ContentRecord[];
      const matched = all.filter((record) => {
        const payload = (record.payload ?? {}) as Record<string, unknown>;
        const allergies = Array.isArray(payload.allergies)
          ? payload.allergies
          : [];
        const tags = Array.isArray(payload.tags) ? payload.tags : [];
        return matchesSearchFields(
          [
            payload.name,
            payload.relation,
            payload.blood_group,
            payload.emergency_contact,
            payload.insurance_info,
            payload.notes,
            ...allergies,
            ...tags,
          ],
          filters.search,
        );
      });
      return paginateFilteredRecords(matched, {
        resource: "health",
        limit,
        cursor,
        fingerprint,
        project: projectHealthSummary,
      });
    },

    async create(ctx: ContentActionContext) {
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        return crud.create(ctx);
      }
      return crud.create({
        ...ctx,
        body: { ...ctx.body, input: normalizeHealthInput(input) },
      });
    },

    async update(ctx: ContentActionContext) {
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        return crud.update(ctx);
      }
      return crud.update({
        ...ctx,
        body: { ...ctx.body, input: normalizeHealthInput(input) },
      });
    },
  };
}
