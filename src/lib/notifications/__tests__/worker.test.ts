// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SystemConfig } from "@/lib/types";

const { getDb, runBackup, runNotificationDispatch } = vi.hoisted(() => ({
  getDb: vi.fn(),
  runBackup: vi.fn(),
  runNotificationDispatch: vi.fn(),
}));

vi.mock("@/lib/mongodb", () => ({ getDb }));
vi.mock("@/lib/backups/service", () => ({ runBackup }));
vi.mock("../dispatcher", () => ({ runNotificationDispatch }));

import { startNotificationWorker, tick, workerHealth } from "../worker";

const runtime = globalThis as typeof globalThis & {
  lifeosWorkers?: NodeJS.Timeout[];
};

const baseSummary = {
  sources_failed: [] as string[],
  deliveries_dead_lettered: 0,
  deliveries_failed: 0,
  items_skipped: 0,
};

function mockDb(modifiedCount = 1) {
  const updateOne = vi.fn().mockResolvedValue({ modifiedCount });
  const collection = vi.fn().mockReturnValue({ updateOne });
  getDb.mockResolvedValue({ collection });
  return { collection, updateOne };
}

async function flushMicrotasks() {
  for (let i = 0; i < 6; i += 1) {
    await Promise.resolve();
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  runBackup.mockResolvedValue(undefined);
  runNotificationDispatch.mockResolvedValue(baseSummary);
});

afterEach(() => {
  if (runtime.lifeosWorkers) {
    for (const timer of runtime.lifeosWorkers) clearInterval(timer);
    delete runtime.lifeosWorkers;
  }
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("tick", () => {
  it("runs backups directly without claiming a notification slot", async () => {
    const { collection } = mockDb();

    await expect(
      tick("backups", new Date("2026-12-26T12:00:00.000Z")),
    ).resolves.toBeUndefined();

    expect(runBackup).toHaveBeenCalledTimes(1);
    expect(collection).not.toHaveBeenCalled();
    expect(runNotificationDispatch).not.toHaveBeenCalled();
  });

  it("claims a 15-second reminders slot, dispatches, and records summed issues", async () => {
    const { collection, updateOne } = mockDb(1);
    const at = new Date("2026-12-26T12:00:30.000Z");
    const slot = Math.floor(at.getTime() / 15_000);
    const summary = {
      sources_failed: ["bills", "people"],
      deliveries_dead_lettered: 1,
      deliveries_failed: 2,
      items_skipped: 3,
    };
    runNotificationDispatch.mockResolvedValue(summary);

    await expect(tick("reminders", at)).resolves.toEqual(summary);

    expect(collection).toHaveBeenCalledWith("system");
    expect(updateOne).toHaveBeenNthCalledWith(
      1,
      {
        _id: "global",
        "notificationSettings.enabled": true,
        $or: [
          { "notificationWorker.reminders.tick": { $lt: slot } },
          { "notificationWorker.reminders.tick": { $exists: false } },
        ],
      },
      { $set: { "notificationWorker.reminders.tick": slot } },
    );
    expect(runNotificationDispatch).toHaveBeenCalledWith({
      lane: "reminders",
      batchSize: 100,
      now: at,
    });
    expect(updateOne).toHaveBeenNthCalledWith(
      2,
      { _id: "global", "notificationWorker.reminders.tick": slot },
      {
        $set: {
          "notificationWorker.reminders.at": at.toISOString(),
          "notificationWorker.reminders.issues": 8,
        },
      },
    );
  });

  it("claims a 60-second modules slot and handles omitted sources_failed", async () => {
    const { updateOne } = mockDb(1);
    const at = new Date("2026-12-26T12:02:00.000Z");
    const slot = Math.floor(at.getTime() / 60_000);
    const summary = {
      deliveries_dead_lettered: 0,
      deliveries_failed: 1,
      items_skipped: 2,
    };
    runNotificationDispatch.mockResolvedValue(summary);

    await expect(tick("modules", at)).resolves.toEqual(summary);

    expect(updateOne).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        $or: [
          { "notificationWorker.modules.tick": { $lt: slot } },
          { "notificationWorker.modules.tick": { $exists: false } },
        ],
      }),
      { $set: { "notificationWorker.modules.tick": slot } },
    );
    expect(updateOne).toHaveBeenNthCalledWith(
      2,
      { _id: "global", "notificationWorker.modules.tick": slot },
      {
        $set: {
          "notificationWorker.modules.at": at.toISOString(),
          "notificationWorker.modules.issues": 3,
        },
      },
    );
  });

  it("skips dispatch when the slot was not claimed", async () => {
    const { updateOne } = mockDb(0);

    await expect(
      tick("reminders", new Date("2026-12-26T12:00:00.000Z")),
    ).resolves.toBeUndefined();

    expect(updateOne).toHaveBeenCalledTimes(1);
    expect(runNotificationDispatch).not.toHaveBeenCalled();
  });

  it("passes now as undefined when no explicit tick time is supplied", async () => {
    vi.useFakeTimers();
    const clock = new Date("2026-12-26T12:05:00.000Z");
    vi.setSystemTime(clock);
    const { updateOne } = mockDb(1);

    await tick("reminders");

    expect(runNotificationDispatch).toHaveBeenCalledWith({
      lane: "reminders",
      batchSize: 100,
      now: undefined,
    });
    expect(updateOne).toHaveBeenNthCalledWith(2, expect.any(Object), {
      $set: {
        "notificationWorker.reminders.at": clock.toISOString(),
        "notificationWorker.reminders.issues": 0,
      },
    });
  });

  it("propagates dispatch errors without writing completion status", async () => {
    const { updateOne } = mockDb(1);
    const error = new Error("dispatch exploded");
    runNotificationDispatch.mockRejectedValue(error);

    await expect(
      tick("reminders", new Date("2026-12-26T12:00:00.000Z")),
    ).rejects.toBe(error);

    expect(updateOne).toHaveBeenCalledTimes(1);
  });
});

describe("startNotificationWorker", () => {
  it("starts three timers once, triggers immediate runs, and is idempotent", async () => {
    vi.useFakeTimers();
    const setIntervalSpy = vi.spyOn(globalThis, "setInterval");
    mockDb(1);

    startNotificationWorker();
    startNotificationWorker();
    await flushMicrotasks();

    expect(setIntervalSpy).toHaveBeenCalledTimes(3);
    expect(runtime.lifeosWorkers).toHaveLength(3);
    expect(setIntervalSpy).toHaveBeenNthCalledWith(
      1,
      expect.any(Function),
      15_000,
    );
    expect(setIntervalSpy).toHaveBeenNthCalledWith(
      2,
      expect.any(Function),
      60_000,
    );
    expect(setIntervalSpy).toHaveBeenNthCalledWith(
      3,
      expect.any(Function),
      60_000,
    );
    expect(runBackup).toHaveBeenCalledTimes(1);
    expect(runNotificationDispatch).toHaveBeenCalledTimes(2);
  });

  it("logs a sanitized error on tick failure and clears the running guard", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-26T12:00:00.000Z"));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockDb(1);
    runBackup.mockRejectedValueOnce(new Error("sensitive db uri"));

    startNotificationWorker();
    await flushMicrotasks();

    expect(errorSpy).toHaveBeenCalledWith(
      "[Notifications] Worker check failed. Check database and delivery settings.",
    );
    expect(errorSpy).not.toHaveBeenCalledWith(
      expect.stringContaining("sensitive db uri"),
    );

    await vi.advanceTimersByTimeAsync(60_000);
    await flushMicrotasks();
    expect(runBackup).toHaveBeenCalledTimes(2);
  });

  it("prevents overlapping executions for the same lane", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-26T12:00:00.000Z"));
    mockDb(1);

    let finishFirst!: () => void;
    const pendingDispatch = new Promise<typeof baseSummary>((resolve) => {
      finishFirst = () => resolve(baseSummary);
    });
    runNotificationDispatch.mockImplementation(({ lane }) =>
      lane === "reminders" ? pendingDispatch : Promise.resolve(baseSummary),
    );

    startNotificationWorker();
    await flushMicrotasks();
    const initialRemindersCalls = runNotificationDispatch.mock.calls.filter(
      ([args]) => args.lane === "reminders",
    ).length;
    expect(initialRemindersCalls).toBe(1);

    await vi.advanceTimersByTimeAsync(15_000);
    await flushMicrotasks();
    const duringOverlapCalls = runNotificationDispatch.mock.calls.filter(
      ([args]) => args.lane === "reminders",
    ).length;
    expect(duringOverlapCalls).toBe(1);

    finishFirst();
    await flushMicrotasks();
    await vi.advanceTimersByTimeAsync(15_000);
    await flushMicrotasks();
    const afterFinishCalls = runNotificationDispatch.mock.calls.filter(
      ([args]) => args.lane === "reminders",
    ).length;
    expect(afterFinishCalls).toBe(2);
  });
});

describe("workerHealth", () => {
  it("returns the oldest lane timestamp and summed issues", () => {
    const worker: SystemConfig["notificationWorker"] = {
      reminders: { tick: 10, at: "2026-12-26T12:05:00.000Z", issues: 2 },
      modules: { tick: 2, at: "2026-12-26T12:03:00.000Z", issues: 5 },
    };

    expect(workerHealth(worker)).toEqual({
      at: "2026-12-26T12:03:00.000Z",
      issues: 7,
    });
  });

  it("omits timestamp when either lane has not recorded a completion", () => {
    const worker: SystemConfig["notificationWorker"] = {
      reminders: { tick: 10, at: "2026-12-26T12:05:00.000Z", issues: 1 },
    };

    expect(workerHealth(worker)).toEqual({ at: undefined, issues: 1 });
  });

  it("defaults to undefined timestamp and zero issues when missing", () => {
    expect(workerHealth(undefined)).toEqual({ at: undefined, issues: 0 });
  });
});
