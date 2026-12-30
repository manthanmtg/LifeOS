/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HABIT_DEFAULTS } from "@/modules/habits/components/types";
import {
  HabitCheckInSchema,
  HabitSettingsSchema,
  createHabitsAdapter,
} from "../adapters/habits";
import { subdocumentVersion } from "../version";
import { MockCollection, mockDb } from "./mongo-mock";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
  default: vi.fn(),
}));

describe("habits cli adapter schemas", () => {
  it("validates check-in dates strictly", () => {
    expect(HabitCheckInSchema.safeParse({ date: "2026-12-20" }).success).toBe(
      true,
    );
    expect(HabitCheckInSchema.safeParse({ date: "2026-02-30" }).success).toBe(
      false,
    );
    expect(HabitCheckInSchema.safeParse({ date: "12/20/2026" }).success).toBe(
      false,
    );
    expect(
      HabitCheckInSchema.safeParse({ date: "2026-12-20", extra: true }).success,
    ).toBe(false);
  });

  it("validates settings patches strictly and rejects empty objects", () => {
    expect(
      HabitSettingsSchema.safeParse({
        defaultFrequency: "weekly",
        defaultTarget: 3,
        weekStartMon: false,
        heatmapMonths: 12,
      }).success,
    ).toBe(true);
    expect(HabitSettingsSchema.safeParse({}).success).toBe(false);
    expect(
      HabitSettingsSchema.safeParse({ defaultFrequency: "monthly" }).success,
    ).toBe(false);
    expect(HabitSettingsSchema.safeParse({ defaultTarget: 0 }).success).toBe(
      false,
    );
    expect(HabitSettingsSchema.safeParse({ defaultTarget: 1.5 }).success).toBe(
      false,
    );
    expect(HabitSettingsSchema.safeParse({ heatmapMonths: 9 }).success).toBe(
      false,
    );
    expect(
      HabitSettingsSchema.safeParse({ weekStartMon: true, unknown: 1 }).success,
    ).toBe(false);
  });
});

describe("habits cli adapter", () => {
  let content: MockCollection;
  let system: MockCollection;
  let db: any;
  let adapter: ReturnType<typeof createHabitsAdapter>;

  beforeEach(() => {
    vi.clearAllMocks();
    content = new MockCollection();
    system = new MockCollection([{ _id: "global" }]);
    db = mockDb({ content, system }) as any;
    adapter = createHabitsAdapter();
  });

  async function createHabit(input: Record<string, unknown>) {
    return adapter.create({
      db,
      query: new URLSearchParams(),
      body: { input },
    });
  }

  it("supports habit CRUD with schema defaults", async () => {
    const created = await createHabit({ name: "Read 20 pages" });
    expect(created.status).toBe(201);
    expect(created.data.payload).toMatchObject({
      name: "Read 20 pages",
      frequency: "daily",
      target_count: 1,
      completions: [],
    });

    const fetched = await adapter.get({
      db,
      id: created.data.id,
      query: new URLSearchParams(),
      body: null,
    });
    expect(fetched.data.id).toBe(created.data.id);

    const listed = await adapter.list({
      db,
      query: new URLSearchParams(),
      body: null,
    });
    expect(listed.data).toHaveLength(1);
  });

  it("filters habits by frequency and search with cursor pagination", async () => {
    const dailyWater = await createHabit({
      name: "Drink water",
      description: "Stay hydrated",
      frequency: "daily",
      target_count: 8,
    });
    const dailyWalk = await createHabit({
      name: "Morning walk",
      description: "Walk around the park and drink water after",
      frequency: "daily",
      target_count: 1,
    });
    await createHabit({
      name: "Water plants",
      description: "Balcony pots",
      frequency: "weekly",
      target_count: 1,
    });

    const daily = await adapter.list({
      db,
      query: new URLSearchParams("frequency=daily"),
      body: null,
    });
    expect(daily.data).toHaveLength(2);
    expect(daily.data.map((r) => r.id).sort()).toEqual(
      [dailyWater.data.id, dailyWalk.data.id].sort(),
    );

    const searchOnly = await adapter.list({
      db,
      query: new URLSearchParams("search=WATER"),
      body: null,
    });
    expect(searchOnly.data).toHaveLength(3);

    const combinedPage1 = await adapter.list({
      db,
      query: new URLSearchParams("frequency=daily&search=water&limit=1"),
      body: null,
    });
    expect(combinedPage1.data).toHaveLength(1);
    expect(combinedPage1.nextCursor).toBeTruthy();

    const combinedPage2 = await adapter.list({
      db,
      query: new URLSearchParams(
        `frequency=daily&search=water&limit=1&cursor=${encodeURIComponent(
          combinedPage1.nextCursor as string,
        )}`,
      ),
      body: null,
    });
    expect(combinedPage2.data).toHaveLength(1);
    expect(combinedPage2.nextCursor).toBeNull();
    expect(combinedPage2.data[0].id).not.toBe(combinedPage1.data[0].id);

    await expect(
      adapter.list({
        db,
        query: new URLSearchParams(
          `frequency=weekly&cursor=${encodeURIComponent(
            combinedPage1.nextCursor as string,
          )}`,
        ),
        body: null,
      }),
    ).rejects.toMatchObject({
      failure: { status: 400, code: "INVALID_INPUT" },
    });

    await expect(
      adapter.list({
        db,
        query: new URLSearchParams("frequency=monthly"),
        body: null,
      }),
    ).rejects.toMatchObject({
      failure: { status: 400, code: "INVALID_INPUT" },
    });

    await expect(
      adapter.list({
        db,
        query: new URLSearchParams("unknown=1"),
        body: null,
      }),
    ).rejects.toMatchObject({
      failure: { status: 400, code: "INVALID_INPUT" },
    });
  });

  it("adds a completion entry on check-in for a new date", async () => {
    const created = await createHabit({ name: "Drink water", target_count: 3 });

    const updated = await adapter["check-in"]({
      db,
      id: created.data.id,
      query: new URLSearchParams(),
      body: { version: created.data.version, input: { date: "2026-12-20" } },
    });

    expect((updated.data.payload as any).completions).toEqual([
      { date: "2026-12-20", count: 1 },
    ]);
  });

  it("increments an existing completion on check-in and caps at target_count", async () => {
    const created = await createHabit({
      name: "Stretch",
      target_count: 2,
      completions: [{ date: "2026-12-20", count: 1 }],
    });

    const second = await adapter["check-in"]({
      db,
      id: created.data.id,
      query: new URLSearchParams(),
      body: { version: created.data.version, input: { date: "2026-12-20" } },
    });
    expect((second.data.payload as any).completions).toEqual([
      { date: "2026-12-20", count: 2 },
    ]);

    const capped = await adapter["check-in"]({
      db,
      id: created.data.id,
      query: new URLSearchParams(),
      body: { version: second.data.version, input: { date: "2026-12-20" } },
    });
    expect((capped.data.payload as any).completions).toEqual([
      { date: "2026-12-20", count: 2 },
    ]);
  });

  it("rejects invalid check-in dates and stale versions", async () => {
    const created = await createHabit({ name: "Meditate" });

    await expect(
      adapter["check-in"]({
        db,
        id: created.data.id,
        query: new URLSearchParams(),
        body: { version: created.data.version, input: { date: "2026-13-01" } },
      }),
    ).rejects.toMatchObject({
      failure: { status: 422, code: "VALIDATION_FAILED" },
    });

    const first = await adapter["check-in"]({
      db,
      id: created.data.id,
      query: new URLSearchParams(),
      body: { version: created.data.version, input: { date: "2026-12-20" } },
    });
    expect(first.data.version).not.toBe(created.data.version);

    await expect(
      adapter["check-in"]({
        db,
        id: created.data.id,
        query: new URLSearchParams(),
        body: { version: created.data.version, input: { date: "2026-12-21" } },
      }),
    ).rejects.toMatchObject({
      failure: { status: 409, code: "CONFLICT" },
    });
  });

  it("removes a matching completion on undo-check-in and preserves others", async () => {
    const created = await createHabit({
      name: "Walk",
      completions: [
        { date: "2026-12-19", count: 1 },
        { date: "2026-12-20", count: 1 },
      ],
    });

    const updated = await adapter["undo-check-in"]({
      db,
      id: created.data.id,
      query: new URLSearchParams(),
      body: { version: created.data.version, input: { date: "2026-12-20" } },
    });

    expect((updated.data.payload as any).completions).toEqual([
      { date: "2026-12-19", count: 1 },
    ]);
  });

  it("handles undo-check-in cleanly when the date has no completion entry", async () => {
    const created = await createHabit({
      name: "Journal",
      completions: [{ date: "2026-12-19", count: 1 }],
    });

    const updated = await adapter["undo-check-in"]({
      db,
      id: created.data.id,
      query: new URLSearchParams(),
      body: { version: created.data.version, input: { date: "2026-12-25" } },
    });

    expect((updated.data.payload as any).completions).toEqual([
      { date: "2026-12-19", count: 1 },
    ]);
  });

  it("computes metrics only from habit documents for the requested date", async () => {
    await content.insertOne({
      module_type: "note",
      payload: { title: "Not a habit" },
      created_at: "2026-12-20T00:00:00.000Z",
      updated_at: "2026-12-20T00:00:00.000Z",
    });
    await createHabit({
      name: "Run",
      target_count: 1,
      completions: [
        { date: "2026-12-18", count: 1 },
        { date: "2026-12-19", count: 1 },
        { date: "2026-12-20", count: 1 },
      ],
    });
    await createHabit({
      name: "Hydrate",
      target_count: 2,
      completions: [{ date: "2026-12-20", count: 1 }],
    });

    const res = await adapter.metrics({
      db,
      query: new URLSearchParams(),
      body: { input: { date: "2026-12-20" } },
    });

    expect(res.data.totalHabits).toBe(2);
    expect(res.data.completedToday).toBe(1);
    expect(res.data.bestCurrentStreak).toBe(3);
    expect(res.data.last7Days).toHaveLength(7);
    expect(res.data.last7Days[6]).toBe(50);
  });

  it("returns zeroed metrics when empty and rejects invalid metrics dates", async () => {
    const empty = await adapter.metrics({
      db,
      query: new URLSearchParams(),
      body: { input: { date: "2026-12-20" } },
    });
    expect(empty.data).toEqual({
      totalHabits: 0,
      completedToday: 0,
      bestCurrentStreak: 0,
      weeklyCompletionRate: 0,
      weeklyTrend: 0,
      last7Days: [0, 0, 0, 0, 0, 0, 0],
    });

    await expect(
      adapter.metrics({
        db,
        query: new URLSearchParams(),
        body: { input: { date: "bad-date" } },
      }),
    ).rejects.toMatchObject({
      failure: { status: 422, code: "VALIDATION_FAILED" },
    });
  });

  it("returns merged default settings and version from settings-get", async () => {
    const initial = await adapter["settings-get"]({
      db,
      query: new URLSearchParams(),
      body: null,
    });
    expect(initial.data.version).toBe(subdocumentVersion(undefined));
    expect(initial.data.settings).toEqual(HABIT_DEFAULTS);

    await system.updateOne(
      { _id: "global" },
      { $set: { habitSettings: { defaultTarget: 4 } } },
    );
    const partial = await adapter["settings-get"]({
      db,
      query: new URLSearchParams(),
      body: null,
    });
    expect(partial.data.version).toBe(subdocumentVersion({ defaultTarget: 4 }));
    expect(partial.data.settings).toEqual({
      ...HABIT_DEFAULTS,
      defaultTarget: 4,
    });
  });

  it("updates settings with optimistic concurrency and validates input/version", async () => {
    const initial = await adapter["settings-get"]({
      db,
      query: new URLSearchParams(),
      body: null,
    });

    await expect(
      adapter["settings-update"]({
        db,
        query: new URLSearchParams(),
        body: { input: { defaultTarget: 2 } },
      }),
    ).rejects.toMatchObject({
      failure: { status: 400, code: "INVALID_INPUT" },
    });

    await expect(
      adapter["settings-update"]({
        db,
        query: new URLSearchParams(),
        body: { version: initial.data.version, input: {} },
      }),
    ).rejects.toMatchObject({
      failure: { status: 422, code: "VALIDATION_FAILED" },
    });

    const updated = await adapter["settings-update"]({
      db,
      query: new URLSearchParams(),
      body: {
        version: initial.data.version,
        input: { defaultFrequency: "weekly", heatmapMonths: 12 },
      },
    });
    expect(updated.data.settings).toEqual({
      ...HABIT_DEFAULTS,
      defaultFrequency: "weekly",
      heatmapMonths: 12,
    });
    expect(updated.data.version).toBe(
      subdocumentVersion(updated.data.settings),
    );

    await expect(
      adapter["settings-update"]({
        db,
        query: new URLSearchParams(),
        body: {
          version: initial.data.version,
          input: { weekStartMon: false },
        },
      }),
    ).rejects.toMatchObject({
      failure: { status: 409, code: "CONFLICT" },
    });

    vi.spyOn(system, "findOneAndUpdate").mockResolvedValueOnce(null);
    await expect(
      adapter["settings-update"]({
        db,
        query: new URLSearchParams(),
        body: {
          version: updated.data.version,
          input: { weekStartMon: false },
        },
      }),
    ).rejects.toMatchObject({
      failure: { status: 409, code: "CONFLICT" },
    });
  });
});
