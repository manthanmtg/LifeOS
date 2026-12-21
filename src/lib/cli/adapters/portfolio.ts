/**
 * Portfolio CLI adapter (`portfolio_profile`).
 */

import { PortfolioProfileSchema } from "@/lib/schemas";
import type { ContentDocument } from "@/lib/types";
import { CliErrors, zodDetails } from "../errors";
import {
  decodeCursor,
  fetchContentPage,
  filterFingerprint,
  parseLimit,
  projectRecord,
  recordVersion,
  stripUndefinedDeep,
  type ContentRecord,
} from "../version";
import {
  createContentAdapter,
  matchesSearchFields,
  paginateFilteredRecords,
  parseBooleanFilter,
  parseDeclaredFilters,
  withNormalizedId,
  type ContentActionContext,
} from "./content";

export const PortfolioCreateInputSchema = PortfolioProfileSchema.strict();

export const PortfolioUpdateInputSchema = PortfolioProfileSchema.partial()
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to update.",
  );

export const PortfolioInitializeInputSchema =
  PortfolioProfileSchema.partial().strict();

const DEFAULT_PORTFOLIO_PROFILE = {
  full_name: "Life OS",
  hero_title: "Builder & Technologist",
  bio: "Personal portfolio managed from LifeOS.",
  skills: ["TypeScript"],
  social_links: [],
  available_for_hire: false,
};

function collectObjectFields(items: unknown, keys: string[]): unknown[] {
  if (!Array.isArray(items)) return [];
  return items.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const record = item as Record<string, unknown>;
    return keys.map((key) => record[key]);
  });
}

export function createPortfolioAdapter() {
  const crud = createContentAdapter({
    resource: "portfolio",
    contentType: "portfolio_profile",
    publicOnCreate: true,
  });

  return {
    ...crud,
    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, [
        "available_for_hire",
        "search",
      ]);
      const available = parseBooleanFilter(
        "available_for_hire",
        filters.available_for_hire,
      );
      const fingerprint = filterFingerprint(filters);
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(
            ctx.query.get("cursor") as string,
            "portfolio",
            fingerprint,
          )
        : undefined;
      const extraFilter: Record<string, unknown> = {};
      if (available !== undefined) {
        extraFilter["payload.available_for_hire"] = available;
      }

      if (!filters.search) {
        const { records, nextCursor } = await fetchContentPage(ctx.db, {
          resource: "portfolio",
          moduleType: "portfolio_profile",
          limit,
          cursor,
          fingerprint,
          extraFilter,
        });
        return {
          data: records.map((r) => projectRecord(withNormalizedId(r))),
          nextCursor,
        };
      }

      const all = (await ctx.db
        .collection<ContentRecord>("content")
        .find({ module_type: "portfolio_profile", ...extraFilter })
        .toArray()) as ContentRecord[];
      const matched = all.filter((record) => {
        const p = (record.payload ?? {}) as Record<string, unknown>;
        const skills = Array.isArray(p.skills) ? (p.skills as unknown[]) : [];
        return matchesSearchFields(
          [
            p.full_name,
            p.hero_title,
            p.sub_headline,
            p.bio,
            ...skills,
            ...collectObjectFields(p.social_links, ["platform", "url"]),
            ...collectObjectFields(p.projects, ["title", "summary"]),
            ...collectObjectFields(p.experience, [
              "title",
              "period",
              "summary",
            ]),
            ...collectObjectFields(p.highlights, ["title", "summary"]),
          ],
          filters.search,
        );
      });
      return paginateFilteredRecords(matched, {
        resource: "portfolio",
        limit,
        cursor,
        fingerprint,
      });
    },

    async initialize(ctx: ContentActionContext) {
      const input = ctx.body?.input ?? {};
      const parsedPartial = PortfolioInitializeInputSchema.safeParse(input);
      if (!parsedPartial.success) {
        throw CliErrors.validationFailed(
          "Portfolio initialization input failed validation.",
          zodDetails(parsedPartial.error),
        );
      }
      const existing = await ctx.db
        .collection("content")
        .findOne({ module_type: "portfolio_profile" });
      if (existing) {
        return {
          data: projectRecord(withNormalizedId(existing as ContentRecord)),
        };
      }

      const candidate = {
        ...DEFAULT_PORTFOLIO_PROFILE,
        ...parsedPartial.data,
      };
      const parsed = PortfolioProfileSchema.safeParse(candidate);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Portfolio profile failed validation.",
          zodDetails(parsed.error),
        );
      }

      const now = new Date().toISOString();
      const storedPayload = stripUndefinedDeep(parsed.data);
      const doc: Omit<ContentDocument, "_id"> = {
        module_type: "portfolio_profile",
        is_public: true,
        created_at: now,
        updated_at: now,
        payload: storedPayload,
      };
      const res = await ctx.db.collection("content").insertOne(doc as never);
      return {
        data: {
          id: String(res.insertedId),
          version: recordVersion({
            payload: storedPayload,
            is_public: true,
            created_at: now,
            updated_at: now,
          }),
          is_public: true,
          created_at: now,
          updated_at: now,
          payload: storedPayload,
        },
        status: 201,
      };
    },
  };
}
