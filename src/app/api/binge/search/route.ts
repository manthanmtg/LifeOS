import { ApiError, ApiSuccess } from "@/lib/api-response";
import { getDb } from "@/lib/mongodb";
import { z } from "zod";

/**
 * TMDB metadata lookup for the Binge module. The API key is stored in module
 * settings (`system.bingeSettings.tmdb_api_key`, ai-usage key pattern) and is
 * never logged or echoed. Without a configured key the endpoint fails with a
 * clear setup hint; the form keeps working with manual entry.
 */

const querySchema = z.object({
  q: z.string().trim().min(1, "A search query is required").max(200),
});

interface TmdbSearchResult {
  media_type?: string;
  id: number;
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  overview?: string;
}

interface BingeMatch {
  tmdb_id: number;
  type: "movie" | "series";
  title: string;
  year: number | undefined;
  poster_url: string | undefined;
  overview: string | undefined;
}

export async function GET(request: Request) {
  try {
    const parsed = querySchema.safeParse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    if (!parsed.success) return ApiError(parsed.error.issues[0].message, 400);

    const db = await getDb();
    const system = await db
      .collection<{
        _id: string;
        bingeSettings?: { tmdb_api_key?: string };
      }>("system")
      .findOne({ _id: "global" });
    const apiKey = system?.bingeSettings?.tmdb_api_key?.trim();
    if (!apiKey) {
      return ApiError(
        "TMDB API key is not configured. Add it in Binge → settings to enable metadata lookup.",
        400,
      );
    }

    const url = new URL("https://api.themoviedb.org/3/search/multi");
    url.searchParams.set("query", parsed.data.q);
    url.searchParams.set("include_adult", "false");
    url.searchParams.set("api_key", apiKey);

    const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) {
      console.error("TMDB search failed", { status: response.status });
      return ApiError("TMDB lookup failed. Check the configured API key.", 502);
    }

    const body = (await response.json()) as { results?: TmdbSearchResult[] };
    const matches: BingeMatch[] = (body.results ?? [])
      .filter(
        (result) =>
          (result.media_type === "movie" || result.media_type === "tv") &&
          !!(result.title || result.name),
      )
      .slice(0, 8)
      .map((result) => {
        const date = result.release_date || result.first_air_date || "";
        const year = /^\d{4}/.exec(date)?.[0];
        return {
          tmdb_id: result.id,
          type:
            result.media_type === "tv"
              ? ("series" as const)
              : ("movie" as const),
          title: (result.title || result.name) as string,
          year: year ? Number(year) : undefined,
          poster_url: result.poster_path
            ? `https://image.tmdb.org/t/p/w500${result.poster_path}`
            : undefined,
          overview: result.overview?.trim() || undefined,
        };
      });

    return ApiSuccess({ matches });
  } catch (error) {
    console.error("Failed to run TMDB search", error);
    return ApiError("Failed to search TMDB", 500);
  }
}
