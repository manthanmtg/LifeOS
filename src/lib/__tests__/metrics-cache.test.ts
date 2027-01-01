/** @vitest-environment node */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Db } from "mongodb";

// Mocking mongodb before importing the module under test
vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
}));

describe("metrics-cache", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it("should fetch and format metrics correctly when cache is empty", async () => {
    const { getTieredVisits } = await import("../metrics-cache");
    const { getDb } = await import("@/lib/mongodb");

    const mockAggregate = vi.fn().mockReturnValue({
      toArray: vi.fn().mockResolvedValue([
        {
          _id: { module: "todo", is_admin: true },
          tier1Count: 10,
          tier2Count: 5,
          tier3Count: 2,
          tier4Count: 1,
        },
        {
          _id: { module: "todo", is_admin: false },
          tier1Count: 100,
          tier2Count: 50,
          tier3Count: 20,
          tier4Count: 10,
        },
      ]),
    });

    const mockDb = {
      collection: vi.fn().mockReturnValue({
        aggregate: mockAggregate,
      }),
    };

    vi.mocked(getDb).mockResolvedValue(mockDb as unknown as Db);

    const result = await getTieredVisits();

    expect(result).toEqual({
      todo: {
        admin: [10, 5, 2, 1],
        public: [100, 50, 20, 10],
      },
    });

    expect(mockDb.collection).toHaveBeenCalledWith("metrics");
    expect(mockAggregate).toHaveBeenCalled();
  });

  it("should use cache on subsequent calls within duration", async () => {
    const { getTieredVisits } = await import("../metrics-cache");
    const { getDb } = await import("@/lib/mongodb");

    const mockAggregate = vi.fn().mockReturnValue({
      toArray: vi.fn().mockResolvedValue([
        {
          _id: { module: "todo", is_admin: true },
          tier1Count: 1,
          tier2Count: 1,
          tier3Count: 1,
          tier4Count: 1,
        },
      ]),
    });

    const mockDb = {
      collection: vi.fn().mockReturnValue({
        aggregate: mockAggregate,
      }),
    };

    vi.mocked(getDb).mockResolvedValue(mockDb as unknown as Db);

    // First call - should hit DB
    await getTieredVisits();
    expect(mockAggregate).toHaveBeenCalledTimes(1);

    // Second call - should use cache
    const result = await getTieredVisits();
    expect(mockAggregate).toHaveBeenCalledTimes(1);
    expect(result.todo.admin).toEqual([1, 1, 1, 1]);
  });

  it("should handle DB errors and return empty object if no cache", async () => {
    const { getTieredVisits } = await import("../metrics-cache");
    const { getDb } = await import("@/lib/mongodb");

    vi.mocked(getDb).mockRejectedValue(new Error("DB Connection Failed"));
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await getTieredVisits();
    expect(result).toEqual({});
    consoleSpy.mockRestore();
  });

  it("should return stale cache if DB error occurs after initial fetch", async () => {
    const { getTieredVisits } = await import("../metrics-cache");
    const { getDb } = await import("@/lib/mongodb");

    const mockAggregate = vi.fn().mockReturnValue({
      toArray: vi.fn().mockResolvedValue([
        {
          _id: { module: "habits", is_admin: true },
          tier1Count: 5,
          tier2Count: 5,
          tier3Count: 5,
          tier4Count: 5,
        },
      ]),
    });

    const mockDb = {
      collection: vi.fn().mockReturnValue({
        aggregate: mockAggregate,
      }),
    };

    vi.mocked(getDb).mockResolvedValueOnce(mockDb as unknown as Db);

    // First call - success
    await getTieredVisits();

    // Force cache expiry by mocking Date.now
    const now = Date.now();
    const sixMinutesLater = now + 6 * 60 * 1000;
    vi.spyOn(Date, "now").mockReturnValue(sixMinutesLater);

    // Second call - DB error
    vi.mocked(getDb).mockRejectedValueOnce(new Error("DB Error"));
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await getTieredVisits();

    // Should return stale cache instead of empty object
    expect(result.habits.admin).toEqual([5, 5, 5, 5]);

    consoleSpy.mockRestore();
    vi.restoreAllMocks();
  });

  it("should ignore results with missing module name", async () => {
    const { getTieredVisits } = await import("../metrics-cache");
    const { getDb } = await import("@/lib/mongodb");

    const mockAggregate = vi.fn().mockReturnValue({
      toArray: vi.fn().mockResolvedValue([
        {
          _id: { module: null, is_admin: true },
          tier1Count: 10,
        },
        {
          _id: { module: "valid", is_admin: true },
          tier1Count: 20,
        },
      ]),
    });

    const mockDb = {
      collection: vi.fn().mockReturnValue({
        aggregate: mockAggregate,
      }),
    };

    vi.mocked(getDb).mockResolvedValue(mockDb as unknown as Db);

    const result = await getTieredVisits();

    expect(result).toHaveProperty("valid");
    expect(result).not.toHaveProperty("null");
    expect(Object.keys(result)).toHaveLength(1);
  });
});

describe("metrics-cache expiry and recovery", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-01T12:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it.each([
    [0, 1],
    [299_999, 1],
    [300_000, 2],
    [300_001, 2],
  ])("refreshes at the expiry boundary after %i ms", async (elapsed, calls) => {
    const { getTieredVisits } = await import("../metrics-cache");
    const { getDb } = await import("@/lib/mongodb");
    const aggregate = vi
      .fn()
      .mockReturnValue({ toArray: vi.fn().mockResolvedValue([]) });
    vi.mocked(getDb).mockResolvedValue({
      collection: () => ({ aggregate }),
    } as unknown as Db);

    await getTieredVisits();
    vi.advanceTimersByTime(elapsed);
    await getTieredVisits();

    expect(aggregate).toHaveBeenCalledTimes(calls);
  });

  it("retries after an initial database failure", async () => {
    const { getTieredVisits } = await import("../metrics-cache");
    const { getDb } = await import("@/lib/mongodb");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const aggregate = vi
      .fn()
      .mockReturnValue({ toArray: vi.fn().mockResolvedValue([]) });
    vi.mocked(getDb)
      .mockRejectedValueOnce(new Error("unavailable"))
      .mockResolvedValueOnce({
        collection: () => ({ aggregate }),
      } as unknown as Db);

    expect(await getTieredVisits()).toEqual({});
    expect(await getTieredVisits()).toEqual({});
    expect(getDb).toHaveBeenCalledTimes(2);
    expect(aggregate).toHaveBeenCalledTimes(1);
  });

  it("queries the 90-day window relative to the current time", async () => {
    const { getTieredVisits } = await import("../metrics-cache");
    const { getDb } = await import("@/lib/mongodb");
    const aggregate = vi
      .fn()
      .mockReturnValue({ toArray: vi.fn().mockResolvedValue([]) });
    vi.mocked(getDb).mockResolvedValue({
      collection: () => ({ aggregate }),
    } as unknown as Db);

    await getTieredVisits();
    expect(aggregate.mock.calls[0][0][0].$match.timestamp.$gte).toBe(
      "2026-03-03T12:00:00.000Z",
    );
  });
});
