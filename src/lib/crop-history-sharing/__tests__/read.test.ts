// @vitest-environment node
import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { authorize, restoring, sharingEnabled } from "../state";
import { readReport } from "../read";

vi.mock("@/lib/mongodb", () => ({ getDb: vi.fn() }));
vi.mock("../state", () => ({
  authorize: vi.fn(),
  restoring: vi.fn(),
  sharingEnabled: vi.fn(),
}));

const VALID_TOKEN = "a".repeat(43);

const cropKey = (token: string, id: string) =>
  createHash("sha256")
    .update(`${token}.${id}`)
    .digest("base64url")
    .slice(0, 16);

function makeScope(
  overrides?: Partial<NonNullable<Awaited<ReturnType<typeof authorize>>>>,
): NonNullable<Awaited<ReturnType<typeof authorize>>> {
  return {
    crops: [
      {
        id: "coffee.main",
        name: "Coffee",
        sourceFields: [{ id: "yield.raw", name: "Yield", type: "number" }],
        calculatedFields: [],
        summaryFields: [{ id: "sum.total", name: "Total", type: "number" }],
        scheduleType: "yearly",
      },
      {
        id: "tea.east",
        name: "Tea",
        sourceFields: [{ id: "yield.raw", name: "Yield", type: "number" }],
        calculatedFields: [],
        summaryFields: [],
        scheduleType: "yearly",
      },
    ],
    areas: [{ id: "north.plot", name: "North Plot" }],
    revision: "rev-1",
    includeNotes: false,
    epoch: "epoch-1",
    ...overrides,
  };
}

function makeDb(keyRows: unknown[], dataRows: unknown[] = []) {
  const limit = vi.fn().mockReturnValue({
    toArray: vi.fn().mockResolvedValue(dataRows),
  });
  const find = vi
    .fn()
    .mockReturnValueOnce({ toArray: vi.fn().mockResolvedValue(keyRows) })
    .mockReturnValueOnce({
      limit,
      toArray: vi.fn().mockResolvedValue(dataRows),
    });
  const db = {
    collection: vi.fn().mockReturnValue({ find }),
  } as unknown as Db;
  vi.mocked(getDb).mockResolvedValue(db);
  return { db, find, limit };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(sharingEnabled).mockReturnValue(true);
  vi.mocked(restoring).mockResolvedValue(false);
  vi.mocked(authorize).mockResolvedValue(makeScope());
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("readReport", () => {
  it("returns null without querying db when sharing is disabled", async () => {
    vi.mocked(sharingEnabled).mockReturnValue(false);

    expect(await readReport(VALID_TOKEN, true, {})).toBeNull();
    expect(getDb).not.toHaveBeenCalled();
    expect(authorize).not.toHaveBeenCalled();
  });

  it("returns null without querying db for malformed tokens", async () => {
    for (const bad of [
      "",
      "short",
      "a".repeat(42),
      "a".repeat(44),
      "!".repeat(43),
    ]) {
      expect(await readReport(bad, true, {})).toBeNull();
    }
    expect(getDb).not.toHaveBeenCalled();
    expect(authorize).not.toHaveBeenCalled();
  });

  it("returns null when authorize rejects the token", async () => {
    vi.mocked(authorize).mockResolvedValue(null);
    makeDb([]);

    expect(await readReport(VALID_TOKEN, true, {})).toBeNull();
  });

  it("returns an empty report when no crops are configured and guards post-check", async () => {
    const emptyScope = makeScope({ crops: [] });
    vi.mocked(authorize).mockResolvedValue(emptyScope);
    makeDb([]);

    const report = await readReport(VALID_TOKEN, true, {});
    expect(report).toEqual({
      name: "",
      choices: [],
      periods: [],
      labels: [],
      missing: false,
      chronological: false,
    });

    vi.mocked(authorize)
      .mockResolvedValueOnce(emptyScope)
      .mockResolvedValueOnce(makeScope());
    makeDb([]);
    expect(await readReport(VALID_TOKEN, true, {})).toBeNull();

    vi.mocked(authorize).mockResolvedValue(emptyScope);
    vi.mocked(restoring).mockResolvedValueOnce(true);
    makeDb([]);
    expect(await readReport(VALID_TOKEN, true, {})).toBeNull();
  });

  it("returns empty periods without issuing a second query when selected crop has no seasons", async () => {
    const { find } = makeDb([]);

    const report = await readReport(VALID_TOKEN, true, {});
    expect(report).toMatchObject({
      name: "Coffee",
      cropKey: cropKey(VALID_TOKEN, "coffee.main"),
      periods: [],
      labels: [],
      choices: [
        { key: cropKey(VALID_TOKEN, "coffee.main"), name: "Coffee", count: 0 },
        { key: cropKey(VALID_TOKEN, "tea.east"), name: "Tea", count: 0 },
      ],
    });
    expect(find).toHaveBeenCalledTimes(1);
  });

  it("builds literal projection for dotted ids and only includes notes when enabled", async () => {
    const keyRows = [
      { payload: { crop_id: "coffee.main", schedule_period: "2025" } },
    ];
    const dataRows = [
      {
        payload: {
          crop_id: "coffee.main",
          schedule_period: "2025",
          source_data: { "north.plot": { "yield.raw": 42 } },
          summary_data: { "sum.total": 42 },
          notes: "harvest ok",
        },
      },
    ];

    const first = makeDb(keyRows, dataRows);
    const withoutNotes = await readReport(VALID_TOKEN, true, {});
    expect(withoutNotes).not.toBeNull();
    expect(withoutNotes).not.toBe("error");
    const firstProjection = first.find.mock.calls[1][1].projection;
    expect(firstProjection["payload.notes"]).toBeUndefined();
    expect(firstProjection["payload.source_data"]).toEqual({
      $arrayToObject: [
        [
          {
            k: { $literal: "north.plot" },
            v: {
              $arrayToObject: [
                [
                  {
                    k: { $literal: "yield.raw" },
                    v: {
                      $ifNull: [
                        {
                          $getField: {
                            field: { $literal: "yield.raw" },
                            input: {
                              $getField: {
                                field: { $literal: "north.plot" },
                                input: "$payload.source_data",
                              },
                            },
                          },
                        },
                        null,
                      ],
                    },
                  },
                ],
              ],
            },
          },
        ],
      ],
    });
    expect(JSON.stringify(withoutNotes)).not.toContain("harvest ok");

    vi.mocked(authorize).mockResolvedValue(makeScope({ includeNotes: true }));
    const second = makeDb(keyRows, dataRows);
    const withNotes = await readReport(VALID_TOKEN, true, {});
    expect(second.find.mock.calls[1][1].projection["payload.notes"]).toBe(1);
    expect(withNotes).toMatchObject({
      periods: [{ label: "2025", notes: "harvest ok" }],
    });
  });

  it("falls back to first crop with seasons and drops stale filters for unknown crop key", async () => {
    const keyRows = [
      { payload: { crop_id: "tea.east", schedule_period: "2024" } },
      { payload: { crop_id: "tea.east", schedule_period: "2025" } },
    ];
    const dataRows = [
      {
        payload: {
          crop_id: "tea.east",
          schedule_period: "2025",
          source_data: { "north.plot": { "yield.raw": 10 } },
          summary_data: {},
        },
      },
      {
        payload: {
          crop_id: "tea.east",
          schedule_period: "2024",
          source_data: { "north.plot": { "yield.raw": 8 } },
          summary_data: {},
        },
      },
    ];
    const { find } = makeDb(keyRows, dataRows);

    const report = await readReport(VALID_TOKEN, true, {
      crop: "unknown-key",
      season: "1999",
    });
    expect(find.mock.calls[1][0]["payload.crop_id"]).toBe("tea.east");
    expect(report).toMatchObject({
      name: "Tea",
      cropKey: cropKey(VALID_TOKEN, "tea.east"),
      missing: false,
      periods: [{ label: "2025" }, { label: "2024" }],
    });
  });

  it("supports analytics mode with explicit seasons limit", async () => {
    const years = ["2021", "2022", "2023", "2024"];
    const keyRows = years.map((schedule_period) => ({
      payload: { crop_id: "coffee.main", schedule_period },
    }));
    const dataRows = years.slice(-3).map((schedule_period) => ({
      payload: {
        crop_id: "coffee.main",
        schedule_period,
        source_data: { "north.plot": { "yield.raw": Number(schedule_period) } },
        summary_data: {},
      },
    }));
    const { limit } = makeDb(keyRows, dataRows);

    const report = await readReport(VALID_TOKEN, "analytics", { seasons: "3" });
    expect(limit).toHaveBeenCalledWith(4);
    expect(report).toMatchObject({
      name: "Coffee",
      chronological: true,
      periods: [{ label: "2022" }, { label: "2023" }, { label: "2024" }],
    });
  });

  it("returns null if scope changes or restore starts after reading rows", async () => {
    const keyRows = [
      { payload: { crop_id: "coffee.main", schedule_period: "2025" } },
    ];
    const dataRows = [
      {
        payload: {
          crop_id: "coffee.main",
          schedule_period: "2025",
          source_data: {},
          summary_data: {},
        },
      },
    ];

    vi.mocked(authorize)
      .mockResolvedValueOnce(makeScope({ revision: "rev-1" }))
      .mockResolvedValueOnce(makeScope({ revision: "rev-2" }));
    makeDb(keyRows, dataRows);
    expect(await readReport(VALID_TOKEN, true, {})).toBeNull();

    vi.mocked(authorize).mockResolvedValue(makeScope());
    vi.mocked(restoring).mockResolvedValueOnce(true);
    makeDb(keyRows, dataRows);
    expect(await readReport(VALID_TOKEN, true, {})).toBeNull();
  });

  it("logs SHARE_READ_FAILED and returns error for invalid season labels", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    for (const badLabel of ["", "   ", "x".repeat(101), 2025]) {
      makeDb([
        { payload: { crop_id: "coffee.main", schedule_period: badLabel } },
      ]);
      expect(await readReport(VALID_TOKEN, true, {})).toBe("error");
    }

    expect(errorSpy).toHaveBeenCalledTimes(4);
    expect(errorSpy).toHaveBeenCalledWith("[crop-history] SHARE_READ_FAILED");
  });

  it("logs SHARE_READ_FAILED and returns error for mismatched or malformed period payloads", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const keyRows = [
      { payload: { crop_id: "coffee.main", schedule_period: "2025" } },
    ];

    // Count mismatch
    makeDb(keyRows, []);
    expect(await readReport(VALID_TOKEN, true, {})).toBe("error");

    // Wrong crop_id
    makeDb(keyRows, [
      {
        payload: {
          crop_id: "tea.east",
          schedule_period: "2025",
          source_data: {},
          summary_data: {},
        },
      },
    ]);
    expect(await readReport(VALID_TOKEN, true, {})).toBe("error");

    // Non-string notes
    makeDb(keyRows, [
      {
        payload: {
          crop_id: "coffee.main",
          schedule_period: "2025",
          source_data: {},
          summary_data: {},
          notes: 123,
        },
      },
    ]);
    expect(await readReport(VALID_TOKEN, true, {})).toBe("error");

    expect(errorSpy).toHaveBeenCalledTimes(3);
  });

  it("logs SHARE_READ_FAILED and returns error when database lookup fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(getDb).mockRejectedValue(new Error("db down"));

    expect(await readReport(VALID_TOKEN, true, {})).toBe("error");
    expect(errorSpy).toHaveBeenCalledWith("[crop-history] SHARE_READ_FAILED");
  });

  it("wraps resolution through AsyncResource in development mode", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const keyRows = [
      { payload: { crop_id: "coffee.main", schedule_period: "2025" } },
    ];
    const dataRows = [
      {
        payload: {
          crop_id: "coffee.main",
          schedule_period: "2025",
          source_data: { "north.plot": { "yield.raw": 15 } },
          summary_data: {},
        },
      },
    ];
    makeDb(keyRows, dataRows);

    const report = await readReport(VALID_TOKEN, true, {});
    expect(report).toMatchObject({
      name: "Coffee",
      periods: [{ label: "2025" }],
    });
  });
});
