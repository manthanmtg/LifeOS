// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cookies } from "next/headers";
import { verifyToken } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";
import { FITNESS_BCA, FITNESS_WEIGH_IN } from "@/modules/fitness/model";
import { GET } from "../route";

vi.mock("next/headers", () => ({
  cookies: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  verifyToken: vi.fn(),
}));

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
}));

function mockCookie(value?: string) {
  vi.mocked(cookies).mockResolvedValue({
    get: vi
      .fn()
      .mockImplementation((name: string) =>
        name === "lifeos_token" && value ? { value } : undefined,
      ),
  } as unknown as Awaited<ReturnType<typeof cookies>>);
}

function mockContentCollection(
  profile: Record<string, unknown> | null,
  fitness: Record<string, unknown>[] = [],
) {
  const findOne = vi.fn().mockResolvedValue(profile);
  const toArray = vi.fn().mockResolvedValue(fitness);
  const find = vi.fn().mockReturnValue({ toArray });
  const collection = vi.fn().mockReturnValue({ findOne, find });
  vi.mocked(getDb).mockResolvedValue({
    collection,
  } as unknown as Awaited<ReturnType<typeof getDb>>);
  return { collection, findOne, find, toArray };
}

describe("GET /api/fitness/weight-history", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCookie("valid-token");
    vi.mocked(verifyToken).mockResolvedValue({ sub: "admin" });
  });

  it("returns 401 when the auth cookie is missing", async () => {
    mockCookie(undefined);

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body).toEqual({ success: false, error: "Unauthorized" });
    expect(verifyToken).not.toHaveBeenCalled();
    expect(getDb).not.toHaveBeenCalled();
  });

  it("returns 401 when token verification fails", async () => {
    vi.mocked(verifyToken).mockResolvedValue(null);

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body).toEqual({ success: false, error: "Unauthorized" });
    expect(verifyToken).toHaveBeenCalledWith("valid-token");
    expect(getDb).not.toHaveBeenCalled();
  });

  it("queries health profile and both fitness content types with expected projections", async () => {
    const { collection, findOne, find } = mockContentCollection(null, []);

    const response = await GET();

    expect(response.status).toBe(200);
    expect(collection).toHaveBeenCalledWith("content");
    expect(findOne).toHaveBeenCalledWith(
      { module_type: "health_profile", "payload.type": "self" },
      {
        sort: { created_at: 1, _id: 1 },
        projection: { "payload.measurements": 1 },
      },
    );
    expect(find).toHaveBeenCalledWith(
      { module_type: { $in: [FITNESS_WEIGH_IN, FITNESS_BCA] } },
      {
        projection: {
          module_type: 1,
          created_at: 1,
          "payload.date": 1,
          "payload.weight_kg": 1,
          "payload.height_cm": 1,
          "payload.notes": 1,
        },
      },
    );
  });

  it("combines, normalizes, and sorts readings from health profile, weigh-ins, and BCA logs", async () => {
    mockContentCollection(
      {
        _id: "profile-1",
        payload: {
          measurements: [
            {
              id: "m-1",
              date: "2026-12-01T08:30:00.000Z",
              weight_kg: 72.4,
              height_cm: 175,
              notes: "Clinic check",
            },
          ],
        },
      },
      [
        {
          _id: "weigh-1",
          module_type: FITNESS_WEIGH_IN,
          created_at: "2026-12-03T06:00:00.000Z",
          payload: {
            date: "2026-12-03T06:00:00.000Z",
            weight_kg: 71.9,
            notes: "Morning",
          },
        },
        {
          _id: "bca-1",
          module_type: FITNESS_BCA,
          created_at: "2026-12-03T09:00:00.000Z",
          payload: {
            date: "2026-12-03",
            weight_kg: 72.1,
            height_cm: 175,
          },
        },
      ],
    );

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.profile_id).toBe("profile-1");
    expect(body.data.readings).toEqual([
      {
        id: "bca-1",
        date: "2026-12-03",
        weight_kg: 72.1,
        height_cm: 175,
        source: "bca",
        recorded_at: "2026-12-03T09:00:00.000Z",
      },
      {
        id: "weigh-1",
        date: "2026-12-03",
        weight_kg: 71.9,
        notes: "Morning",
        source: "weigh_in",
        recorded_at: "2026-12-03T06:00:00.000Z",
      },
      {
        id: "m-1",
        date: "2026-12-01",
        weight_kg: 72.4,
        height_cm: 175,
        notes: "Clinic check",
        source: "health",
        recorded_at: "2026-12-01T08:30:00.000Z",
      },
    ]);
  });

  it("breaks date and recorded_at ties by id descending", async () => {
    mockContentCollection(null, [
      {
        _id: "a-id",
        module_type: FITNESS_WEIGH_IN,
        created_at: "2026-12-05T07:00:00.000Z",
        payload: { date: "2026-12-05", weight_kg: 70 },
      },
      {
        _id: "b-id",
        module_type: FITNESS_WEIGH_IN,
        created_at: "2026-12-05T07:00:00.000Z",
        payload: { date: "2026-12-05", weight_kg: 70.5 },
      },
    ]);

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.readings.map((r: { id: string }) => r.id)).toEqual([
      "b-id",
      "a-id",
    ]);
  });

  it("returns profile_id null when no health profile exists", async () => {
    mockContentCollection(null, [
      {
        _id: "weigh-only",
        module_type: FITNESS_WEIGH_IN,
        created_at: "2026-12-10T07:00:00.000Z",
        payload: { date: "2026-12-10", weight_kg: 69.8 },
      },
    ]);

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toEqual({
      profile_id: null,
      readings: [
        {
          id: "weigh-only",
          date: "2026-12-10",
          weight_kg: 69.8,
          source: "weigh_in",
          recorded_at: "2026-12-10T07:00:00.000Z",
        },
      ],
    });
  });

  it("handles missing or non-array measurements without failing", async () => {
    mockContentCollection(
      { _id: "profile-bad", payload: { measurements: "not-an-array" } },
      [],
    );

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toEqual({ profile_id: "profile-bad", readings: [] });
  });

  it("returns an empty readings list when no records exist", async () => {
    mockContentCollection(null, []);

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toEqual({ profile_id: null, readings: [] });
  });

  it("skips malformed health and fitness readings", async () => {
    mockContentCollection(
      {
        _id: "profile-1",
        payload: {
          measurements: [
            null,
            { date: "2026-12-01", weight_kg: 70 },
            { id: "bad-date", date: 20261201, weight_kg: 70 },
            { id: "zero", date: "2026-12-02", weight_kg: 0 },
            { id: "neg", date: "2026-12-02", weight_kg: -5 },
            { id: "nan", date: "2026-12-02", weight_kg: Number.NaN },
            {
              id: "inf",
              date: "2026-12-02",
              weight_kg: Number.POSITIVE_INFINITY,
            },
            { id: "str", date: "2026-12-02", weight_kg: "70" },
            { id: "valid-m", date: "2026-12-04", weight_kg: 73 },
          ],
        },
      },
      [
        {
          _id: "missing-payload",
          module_type: FITNESS_WEIGH_IN,
          payload: null,
        },
        {
          _id: "bad-weight",
          module_type: FITNESS_BCA,
          payload: { date: "2026-12-03", weight_kg: 0 },
        },
        {
          _id: "valid-f",
          module_type: FITNESS_WEIGH_IN,
          created_at: "2026-12-05T07:00:00.000Z",
          payload: { date: "2026-12-05", weight_kg: 72.5 },
        },
      ],
    );

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.readings.map((r: { id: string }) => r.id)).toEqual([
      "valid-f",
      "valid-m",
    ]);
  });

  it("returns 500 with a generic message when database access throws", async () => {
    vi.mocked(getDb).mockRejectedValue(new Error("sensitive mongo error"));

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body).toEqual({
      success: false,
      error: "Unable to load weight history",
    });
  });
});
