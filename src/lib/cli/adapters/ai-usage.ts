/**
 * AI Usage CLI adapter (`ai_usage` + safe `ai_providers` projections).
 */

import { ObjectId } from "mongodb";
import { z } from "zod";
import { AiUsageSchema } from "@/lib/schemas";
import type { ContentDocument } from "@/lib/types";
import { CliErrors, zodDetails } from "../errors";
import {
  contentIdValid,
  decodeCursor,
  fetchContentPage,
  filterFingerprint,
  parseLimit,
  projectRecord,
  stripUndefinedDeep,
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
  parseEnumFilter,
  PROTECTED_RECORD_FIELDS,
  withNormalizedId,
  type ContentActionContext,
} from "./content";

const AI_PROVIDERS = [
  "openai",
  "anthropic",
  "google",
  "mistral",
  "cohere",
  "perplexity",
  "groq",
  "together",
  "fireworks",
  "deepseek",
  "xai",
  "other",
] as const;

export const AiUsageCreateInputSchema = AiUsageSchema.extend({
  date: CliDateInputSchema,
}).strict();

export const AiUsageUpdateInputSchema = AiUsageCreateInputSchema.partial()
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to update.",
  );

export const AiProviderSummariesInputSchema = z
  .object({
    active_only: z.boolean().default(false),
  })
  .strict();

export const AiLimitsInputSchema = z
  .object({
    provider_id: z
      .string()
      .trim()
      .regex(/^[a-f\d]{24}$/i, "Must be a valid ObjectId")
      .optional(),
  })
  .strict();

export const AiSyncInputSchema = z
  .object({
    provider_id: z
      .string()
      .trim()
      .regex(/^[a-f\d]{24}$/i, "Must be a valid ObjectId")
      .optional(),
    days: z.number().int().min(1).max(90).default(30),
  })
  .strict();

interface ProviderConfigDoc {
  _id: ObjectId | string;
  name: string;
  provider: "openai" | "anthropic";
  admin_api_key?: string;
  plan?: string;
  monthly_budget?: number;
  organization_name?: string;
  is_active?: boolean;
  last_synced_at?: string;
  created_at?: string;
  updated_at?: string;
}

function maskKey(key: unknown): string | undefined {
  if (typeof key !== "string" || !key) return undefined;
  if (key.length <= 8) return `****${key.slice(-4)}`;
  return `${key.slice(0, 7)}...${key.slice(-4)}`;
}

function parseAnthropicHeaders(headers: Headers) {
  const specs = [
    [
      "Requests / min",
      "anthropic-ratelimit-requests-limit",
      "anthropic-ratelimit-requests-remaining",
      "anthropic-ratelimit-requests-reset",
    ],
    [
      "Tokens / min",
      "anthropic-ratelimit-tokens-limit",
      "anthropic-ratelimit-tokens-remaining",
      "anthropic-ratelimit-tokens-reset",
    ],
  ] as const;
  const windows: Array<{
    label: string;
    limit: number;
    remaining: number;
    reset_at?: string;
  }> = [];
  for (const [label, limH, remH, resetH] of specs) {
    const raw = headers.get(limH);
    if (!raw) continue;
    const limit = parseInt(raw, 10);
    if (!Number.isNaN(limit) && limit > 0) {
      windows.push({
        label,
        limit,
        remaining: parseInt(headers.get(remH) || "0", 10),
        reset_at: headers.get(resetH) || undefined,
      });
    }
  }
  return windows;
}

function parseOpenAIHeaders(headers: Headers) {
  const windows: Array<{
    label: string;
    limit: number;
    remaining: number;
    reset_at?: string;
  }> = [];
  const pairs = [
    [
      "Requests / min",
      "x-ratelimit-limit-requests",
      "x-ratelimit-remaining-requests",
      "x-ratelimit-reset-requests",
    ],
    [
      "Tokens / min",
      "x-ratelimit-limit-tokens",
      "x-ratelimit-remaining-tokens",
      "x-ratelimit-reset-tokens",
    ],
  ] as const;
  for (const [label, limH, remH, resetH] of pairs) {
    const raw = headers.get(limH);
    if (!raw) continue;
    const limit = parseInt(raw, 10);
    if (!Number.isNaN(limit) && limit > 0) {
      windows.push({
        label,
        limit,
        remaining: parseInt(headers.get(remH) || "0", 10),
        reset_at: headers.get(resetH) || undefined,
      });
    }
  }
  return windows;
}

export function createAiUsageAdapter() {
  const crud = createContentAdapter({
    resource: "ai-usage",
    contentType: "ai_usage",
  });

  return {
    ...crud,
    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, [
        "provider",
        "model",
        "synced",
        "from",
        "to",
        "search",
      ]);
      const provider = parseEnumFilter(
        "provider",
        filters.provider,
        AI_PROVIDERS,
      );
      const synced = parseBooleanFilter("synced", filters.synced);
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
            "ai-usage",
            fingerprint,
          )
        : undefined;

      const extraFilter: Record<string, unknown> = {};
      if (provider) extraFilter["payload.provider"] = provider;
      if (filters.model) extraFilter["payload.model"] = filters.model;
      if (synced !== undefined) extraFilter["payload.synced"] = synced;
      if (fromBound || toBound) {
        const range: Record<string, string> = {};
        if (fromBound) range.$gte = fromBound;
        if (toBound) range.$lte = toBound;
        extraFilter["payload.date"] = range;
      }

      if (!filters.search) {
        const { records, nextCursor } = await fetchContentPage(ctx.db, {
          resource: "ai-usage",
          moduleType: "ai_usage",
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
        .find({ module_type: "ai_usage", ...extraFilter })
        .toArray()) as ContentRecord[];
      const matched = all.filter((record) => {
        const p = (record.payload ?? {}) as Record<string, unknown>;
        return matchesSearchFields(
          [p.provider, p.model, p.session_label, p.api_key_label, p.notes],
          filters.search,
        );
      });
      return paginateFilteredRecords(matched, {
        resource: "ai-usage",
        limit,
        cursor,
        fingerprint,
      });
    },

    async create(ctx: ContentActionContext) {
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw CliErrors.invalidInput(
          "A JSON body with an `input` object is required.",
        );
      }
      const parsedInput = AiUsageCreateInputSchema.safeParse(input);
      if (!parsedInput.success) {
        throw CliErrors.validationFailed(
          "AI usage entry failed validation.",
          zodDetails(parsedInput.error),
        );
      }
      const next = {
        ...parsedInput.data,
        date: normalizeCliDate(parsedInput.data.date, "start"),
      };
      return crud.create({
        ...ctx,
        body: { input: next as Record<string, unknown> },
      });
    },

    async update(ctx: ContentActionContext) {
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw CliErrors.invalidInput(
          "A JSON body with an `input` object is required.",
        );
      }
      for (const field of Object.keys(input)) {
        if (PROTECTED_RECORD_FIELDS.has(field)) {
          throw CliErrors.invalidInput(
            `Field "${field}" is not writable through the CLI.`,
          );
        }
      }
      const parsedPartial = AiUsageUpdateInputSchema.safeParse(input);
      if (!parsedPartial.success) {
        throw CliErrors.validationFailed(
          "AI usage update failed validation.",
          zodDetails(parsedPartial.error),
        );
      }
      const next: Record<string, unknown> = { ...parsedPartial.data };
      if (typeof next.date === "string") {
        next.date = normalizeCliDate(next.date, "start");
      }
      return crud.update({
        ...ctx,
        body: { version: ctx.body?.version, input: next },
      });
    },

    async "provider-summaries"(ctx: ContentActionContext) {
      const parsed = AiProviderSummariesInputSchema.safeParse(
        ctx.body?.input ?? {},
      );
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Provider summary filter failed validation.",
          zodDetails(parsed.error),
        );
      }
      const query = parsed.data.active_only ? { is_active: true } : {};
      const providers = (await ctx.db
        .collection("ai_providers")
        .find(query)
        .toArray()) as ProviderConfigDoc[];
      const usageDocs = await ctx.db
        .collection("content")
        .find({ module_type: "ai_usage" })
        .toArray();

      const totalsByConfig = new Map<
        string,
        { cost: number; tokens: number; entries: number }
      >();
      const totalsByProvider = new Map<
        string,
        { cost: number; tokens: number; entries: number }
      >();

      for (const doc of usageDocs) {
        const p = (doc.payload ?? {}) as Record<string, unknown>;
        const cost = Number(p.cost ?? 0);
        const tokens =
          Number(p.input_tokens ?? 0) + Number(p.output_tokens ?? 0);
        const cfgId =
          typeof p.provider_config_id === "string"
            ? p.provider_config_id
            : undefined;
        if (cfgId) {
          const prev = totalsByConfig.get(cfgId) ?? {
            cost: 0,
            tokens: 0,
            entries: 0,
          };
          totalsByConfig.set(cfgId, {
            cost: prev.cost + cost,
            tokens: prev.tokens + tokens,
            entries: prev.entries + 1,
          });
        }
        const prov = String(p.provider ?? "other");
        const prevP = totalsByProvider.get(prov) ?? {
          cost: 0,
          tokens: 0,
          entries: 0,
        };
        totalsByProvider.set(prov, {
          cost: prevP.cost + cost,
          tokens: prevP.tokens + tokens,
          entries: prevP.entries + 1,
        });
      }

      // Never expose plaintext `admin_api_key` in CLI output.
      const safeProviders = providers.map((p) => {
        const id = String(p._id);
        const stats = totalsByConfig.get(id) ?? {
          cost: 0,
          tokens: 0,
          entries: 0,
        };
        return {
          id,
          name: p.name,
          provider: p.provider,
          masked_api_key: maskKey(p.admin_api_key),
          plan: p.plan,
          monthly_budget: p.monthly_budget,
          organization_name: p.organization_name,
          is_active: p.is_active !== false,
          last_synced_at: p.last_synced_at,
          usage: stats,
        };
      });

      return {
        data: {
          providers: safeProviders,
          byProvider: Object.fromEntries(totalsByProvider),
        },
      };
    },

    async limits(ctx: ContentActionContext) {
      const parsed = AiLimitsInputSchema.safeParse(ctx.body?.input ?? {});
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Limits query failed validation.",
          zodDetails(parsed.error),
        );
      }
      const query: Record<string, unknown> = { is_active: true };
      if (parsed.data.provider_id) {
        query._id = new ObjectId(parsed.data.provider_id);
      }
      const providers = (await ctx.db
        .collection("ai_providers")
        .find(query)
        .toArray()) as ProviderConfigDoc[];

      const results = await Promise.all(
        providers.map(async (p) => {
          const fetchedAt = new Date().toISOString();
          if (!p.admin_api_key) {
            return {
              provider_id: String(p._id),
              provider_name: p.name,
              provider_type: p.provider,
              windows: [],
              fetched_at: fetchedAt,
              error: "No API key configured.",
            };
          }
          try {
            const url =
              p.provider === "anthropic"
                ? "https://api.anthropic.com/v1/models?limit=1"
                : "https://api.openai.com/v1/models";
            const headers: Record<string, string> =
              p.provider === "anthropic"
                ? {
                    "x-api-key": p.admin_api_key,
                    "anthropic-version": "2023-06-01",
                  }
                : { Authorization: `Bearer ${p.admin_api_key}` };
            const res = await fetch(url, { headers });
            const windows =
              p.provider === "anthropic"
                ? parseAnthropicHeaders(res.headers)
                : parseOpenAIHeaders(res.headers);
            return {
              provider_id: String(p._id),
              provider_name: p.name,
              provider_type: p.provider,
              windows,
              fetched_at: fetchedAt,
              ...(res.ok ? {} : { error: `Upstream HTTP ${res.status}` }),
            };
          } catch (err) {
            return {
              provider_id: String(p._id),
              provider_name: p.name,
              provider_type: p.provider,
              windows: [],
              fetched_at: fetchedAt,
              error: err instanceof Error ? err.message : "Fetch failed",
            };
          }
        }),
      );

      return { data: { providers: results } };
    },

    async sync(ctx: ContentActionContext) {
      const parsed = AiSyncInputSchema.safeParse(ctx.body?.input ?? {});
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Sync input failed validation.",
          zodDetails(parsed.error),
        );
      }
      const query: Record<string, unknown> = { is_active: true };
      if (parsed.data.provider_id) {
        if (!contentIdValid(parsed.data.provider_id)) {
          throw CliErrors.invalidInput("Invalid provider_id.");
        }
        query._id = new ObjectId(parsed.data.provider_id);
      }
      const providers = (await ctx.db
        .collection("ai_providers")
        .find(query)
        .toArray()) as ProviderConfigDoc[];
      if (parsed.data.provider_id && providers.length === 0) {
        throw CliErrors.recordNotFound(
          "ai-usage",
          "Active provider not found.",
        );
      }

      const endMs = Date.now();
      const startMs = endMs - parsed.data.days * 86_400_000;
      const startSec = Math.floor(startMs / 1000);
      const endSec = Math.floor(endMs / 1000);
      const results: Array<{
        provider_id: string;
        provider_name: string;
        provider_type: string;
        status: "success" | "error";
        entries_synced: number;
        error?: string;
      }> = [];

      for (const config of providers) {
        const cfgId = String(config._id);
        if (!config.admin_api_key) {
          results.push({
            provider_id: cfgId,
            provider_name: config.name,
            provider_type: config.provider,
            status: "error",
            entries_synced: 0,
            error: "Missing API key",
          });
          continue;
        }
        try {
          const buckets: Array<Record<string, unknown>> = [];
          if (config.provider === "openai") {
            const url = new URL(
              "https://api.openai.com/v1/organization/usage/completions",
            );
            url.searchParams.set("start_time", String(startSec));
            url.searchParams.set("end_time", String(endSec));
            url.searchParams.set("bucket_width", "1d");
            url.searchParams.append("group_by[]", "model");
            const res = await fetch(url.toString(), {
              headers: { Authorization: `Bearer ${config.admin_api_key}` },
            });
            if (!res.ok) {
              throw new Error(`OpenAI API HTTP ${res.status}`);
            }
            const json = (await res.json()) as {
              data?: Array<{
                start_time?: number;
                results?: Array<{
                  model?: string;
                  input_tokens?: number;
                  output_tokens?: number;
                  num_model_requests?: number;
                }>;
              }>;
            };
            for (const bucket of json.data ?? []) {
              const dateIso = bucket.start_time
                ? new Date(bucket.start_time * 1000).toISOString()
                : new Date().toISOString();
              for (const r of bucket.results ?? []) {
                buckets.push({
                  provider: "openai",
                  provider_config_id: cfgId,
                  model: r.model || "unknown",
                  input_tokens: r.input_tokens ?? 0,
                  output_tokens: r.output_tokens ?? 0,
                  cache_read_tokens: 0,
                  cache_write_tokens: 0,
                  num_requests: r.num_model_requests ?? 0,
                  cost: 0,
                  currency: "USD",
                  date: dateIso,
                  bucket_width: "1d",
                  synced: true,
                });
              }
            }
          } else {
            const url = new URL(
              "https://api.anthropic.com/v1/organizations/usage_report/messages",
            );
            url.searchParams.set(
              "starting_at",
              new Date(startMs).toISOString(),
            );
            url.searchParams.set("ending_at", new Date(endMs).toISOString());
            url.searchParams.set("bucket_width", "1d");
            const res = await fetch(url.toString(), {
              headers: {
                "x-api-key": config.admin_api_key,
                "anthropic-version": "2023-06-01",
              },
            });
            if (!res.ok) {
              throw new Error(`Anthropic API HTTP ${res.status}`);
            }
            const json = (await res.json()) as {
              data?: Array<{
                starting_at?: string;
                results?: Array<{
                  model?: string;
                  uncached_input_tokens?: number;
                  output_tokens?: number;
                  cache_read_input_tokens?: number;
                }>;
              }>;
            };
            for (const bucket of json.data ?? []) {
              const dateIso = bucket.starting_at
                ? new Date(bucket.starting_at).toISOString()
                : new Date().toISOString();
              for (const r of bucket.results ?? []) {
                buckets.push({
                  provider: "anthropic",
                  provider_config_id: cfgId,
                  model: r.model || "unknown",
                  input_tokens: r.uncached_input_tokens ?? 0,
                  output_tokens: r.output_tokens ?? 0,
                  cache_read_tokens: r.cache_read_input_tokens ?? 0,
                  cache_write_tokens: 0,
                  num_requests: 0,
                  cost: 0,
                  currency: "USD",
                  date: dateIso,
                  bucket_width: "1d",
                  synced: true,
                });
              }
            }
          }

          await ctx.db.collection("content").deleteMany({
            module_type: "ai_usage",
            "payload.provider_config_id": cfgId,
            "payload.synced": true,
            "payload.date": {
              $gte: new Date(startMs).toISOString(),
              $lte: new Date(endMs).toISOString(),
            },
          });

          const now = new Date().toISOString();
          if (buckets.length > 0) {
            const docs: Array<Omit<ContentDocument, "_id">> = buckets.map(
              (b) => ({
                module_type: "ai_usage",
                is_public: false,
                created_at: now,
                updated_at: now,
                payload: stripUndefinedDeep(b),
              }),
            );
            await ctx.db.collection("content").insertMany(docs as never[]);
          }

          await ctx.db
            .collection<ProviderConfigDoc>("ai_providers")
            .updateOne(
              { _id: config._id },
              { $set: { last_synced_at: now, updated_at: now } },
            );

          results.push({
            provider_id: cfgId,
            provider_name: config.name,
            provider_type: config.provider,
            status: "success",
            entries_synced: buckets.length,
          });
        } catch (err) {
          results.push({
            provider_id: cfgId,
            provider_name: config.name,
            provider_type: config.provider,
            status: "error",
            entries_synced: 0,
            error: err instanceof Error ? err.message : "Sync failed",
          });
        }
      }

      return { data: { days: parsed.data.days, results } };
    },
  };
}
