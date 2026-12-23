import { getDb } from "@/lib/mongodb";
import { ApiSuccess, ApiError } from "@/lib/api-response";
import { cookies } from "next/headers";
import { verifyToken } from "@/lib/auth";

interface LimitWindow {
  label: string;
  limit: number;
  remaining: number;
  reset_at?: string; // ISO string or relative like "1m30s"
}

interface ProviderLimitResult {
  provider_id: string;
  provider_name: string;
  provider_type: string;
  windows: LimitWindow[];
  fetched_at: string;
  error?: string;
}

const LIMITS_CACHE_TTL_MS = 30_000;

type LimitsCacheEntry = {
  expiresAt: number;
  results: ProviderLimitResult[];
};

let limitsCache: LimitsCacheEntry | null = null;
let inFlightLimitsFetch: Promise<ProviderLimitResult[]> | null = null;

function getFreshCachedLimits(now = Date.now()): ProviderLimitResult[] | null {
  if (!limitsCache || now > limitsCache.expiresAt) return null;
  return limitsCache.results;
}

function addWindow(
  windows: LimitWindow[],
  label: string,
  rawLimit: string | null,
  rawRemaining: string | null,
  reset: string | null,
) {
  // Missing remaining headers are unknown, never evidence of exhaustion.
  if (
    !rawLimit ||
    !rawRemaining ||
    !/^\d+$/.test(rawLimit) ||
    !/^\d+$/.test(rawRemaining)
  )
    return;
  const limit = Number(rawLimit);
  const remaining = Number(rawRemaining);
  if (!Number.isSafeInteger(limit) || !limit || remaining > limit) return;
  windows.push({ label, limit, remaining, reset_at: reset || undefined });
}

function parseAnthropicLimits(headers: Headers): LimitWindow[] {
  const windows: LimitWindow[] = [];

  const pairs: Array<{
    label: string;
    limitH: string;
    remainingH: string;
    resetH: string;
  }> = [
    {
      label: "Requests / min",
      limitH: "anthropic-ratelimit-requests-limit",
      remainingH: "anthropic-ratelimit-requests-remaining",
      resetH: "anthropic-ratelimit-requests-reset",
    },
    {
      label: "Tokens / min",
      limitH: "anthropic-ratelimit-tokens-limit",
      remainingH: "anthropic-ratelimit-tokens-remaining",
      resetH: "anthropic-ratelimit-tokens-reset",
    },
    {
      label: "Input tokens / min",
      limitH: "anthropic-ratelimit-input-tokens-limit",
      remainingH: "anthropic-ratelimit-input-tokens-remaining",
      resetH: "anthropic-ratelimit-input-tokens-reset",
    },
    {
      label: "Output tokens / min",
      limitH: "anthropic-ratelimit-output-tokens-limit",
      remainingH: "anthropic-ratelimit-output-tokens-remaining",
      resetH: "anthropic-ratelimit-output-tokens-reset",
    },
  ];

  for (const p of pairs) {
    addWindow(
      windows,
      p.label,
      headers.get(p.limitH),
      headers.get(p.remainingH),
      headers.get(p.resetH),
    );
  }

  return windows;
}

function parseOpenAILimits(headers: Headers): LimitWindow[] {
  const windows: LimitWindow[] = [];

  for (const kind of ["requests", "tokens"]) {
    addWindow(
      windows,
      kind === "requests" ? "Requests / min" : "Tokens / min",
      headers.get("x-ratelimit-limit-" + kind),
      headers.get("x-ratelimit-remaining-" + kind),
      headers.get("x-ratelimit-reset-" + kind),
    );
  }

  return windows;
}

export async function GET() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("lifeos_token")?.value;
    const isAdmin = token ? !!(await verifyToken(token)) : false;
    if (!isAdmin) return ApiError("Unauthorized", 401);

    const now = Date.now();
    const cached = getFreshCachedLimits(now);
    if (cached) {
      return ApiSuccess({ results: cached });
    }

    if (!inFlightLimitsFetch) {
      const fetchedAt = new Date().toISOString();
      inFlightLimitsFetch = (async () => {
        const db = await getDb();
        const collection = db.collection("ai_providers");
        const providers = await collection
          .find({ is_active: true })
          .project({ name: 1, provider: 1, admin_api_key: 1 })
          .toArray();

        const results = await Promise.all(
          providers.map(async (config) => {
            const base: ProviderLimitResult = {
              provider_id: config._id.toString(),
              provider_name: config.name,
              provider_type: config.provider,
              windows: [],
              fetched_at: fetchedAt,
            };

            try {
              if (config.provider === "anthropic") {
                // A lightweight GET to /v1/models returns rate limit headers
                const res = await fetch("https://api.anthropic.com/v1/models", {
                  headers: {
                    "x-api-key": config.admin_api_key,
                    "anthropic-version": "2023-06-01",
                  },
                });
                base.windows = parseAnthropicLimits(res.headers);
                if (!res.ok && base.windows.length === 0) {
                  base.error = "Failed to fetch limits";
                }
              } else if (config.provider === "openai") {
                // Admin keys work for /v1/models list
                const res = await fetch("https://api.openai.com/v1/models", {
                  headers: { Authorization: `Bearer ${config.admin_api_key}` },
                });
                base.windows = parseOpenAILimits(res.headers);
                if (!res.ok && base.windows.length === 0) {
                  base.error = "Failed to fetch limits";
                }
              }
            } catch {
              base.error = "Failed to fetch limits";
            }

            if (base.windows.length) {
              const used_percent = Math.max(
                ...base.windows.map(({ limit, remaining }) =>
                  Math.floor(((limit - remaining) * 100) / limit),
                ),
              );
              try {
                await collection.updateOne(
                  { _id: config._id },
                  {
                    $set: {
                      last_limit_observation: {
                        observed_at: fetchedAt,
                        used_percent,
                      },
                    },
                  },
                );
              } catch {
                console.error(
                  "Could not record AI provider rate limit observation",
                );
              }
            }
            return base;
          }),
        );

        limitsCache = {
          expiresAt: Date.now() + LIMITS_CACHE_TTL_MS,
          results,
        };

        return results;
      })().finally(() => {
        inFlightLimitsFetch = null;
      });
    }

    const results = await inFlightLimitsFetch;
    return ApiSuccess({ results });
  } catch (error) {
    console.error("GET /api/ai-usage/limits failed:", error);
    return ApiError("Failed to fetch limits", 500);
  }
}
