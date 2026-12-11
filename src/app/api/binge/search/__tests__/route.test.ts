// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../route";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
  default: vi.fn(),
}));

import { getDb } from "@/lib/mongodb";

const dbMock = vi.mocked(getDb);

function mockSystem(settings: unknown) {
  const system = {
    collection: () => ({
      findOne: vi
        .fn()
        .mockResolvedValue(
          settings === undefined ? null : { _id: "global", ...settings },
        ),
    }),
  };
  dbMock.mockResolvedValue(system as never);
}

function tmdbResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), { status });
}

function requestFor(q: string) {
  return new Request(
    `http://localhost:3091/api/binge/search?q=${encodeURIComponent(q)}`,
  );
}

const tmdbPayload = {
  results: [
    {
      media_type: "movie",
      id: 42,
      title: "Hackers",
      release_date: "1995-09-14",
      poster_path: "/abc.jpg",
      overview: "  Hack the planet.  ",
    },
    {
      media_type: "tv",
      id: 7,
      name: "Mr. Robot",
      first_air_date: "2015-06-24",
      poster_path: null,
    },
    { media_type: "person", id: 9, name: "Someone" },
  ],
};

describe("GET /api/binge/search", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("maps TMDB movie and tv results into binge matches", async () => {
    mockSystem({ bingeSettings: { tmdb_api_key: "k" } });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(tmdbResponse(tmdbPayload)),
    );

    const response = await GET(requestFor("hackers"));
    const body = await response.json();
    expect(body).toEqual({
      success: true,
      data: {
        matches: [
          {
            tmdb_id: 42,
            type: "movie",
            title: "Hackers",
            year: 1995,
            poster_url: "https://image.tmdb.org/t/p/w500/abc.jpg",
            overview: "Hack the planet.",
          },
          {
            tmdb_id: 7,
            type: "series",
            title: "Mr. Robot",
            year: 2015,
            poster_url: undefined,
            overview: undefined,
          },
        ],
      },
    });
    // The key is sent to TMDB but never echoed back or logged.
    expect(JSON.stringify(body)).not.toContain('"k"');
    vi.unstubAllGlobals();
  });

  it("fails with a setup hint when no TMDB key is configured", async () => {
    mockSystem(undefined);

    const response = await GET(requestFor("anything"));
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: expect.stringContaining("TMDB API key is not configured"),
    });
  });

  it("maps TMDB failures to a 502 without leaking the key", async () => {
    mockSystem({ bingeSettings: { tmdb_api_key: "secret-key" } });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(tmdbResponse({}, 401)));

    const response = await GET(requestFor("x"));
    expect(response.status).toBe(502);
    const body = await response.json();
    expect(body.success).toBe(false);
    expect(JSON.stringify(body)).not.toContain("secret-key");
    vi.unstubAllGlobals();
  });

  it("rejects empty queries", async () => {
    const response = await GET(requestFor("  "));
    expect(response.status).toBe(400);
  });
});
