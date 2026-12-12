/** @vitest-environment node */
import { describe, it, expect, beforeEach } from "vitest";
import { mockDb, MockCollection } from "@/lib/cli/__tests__/mongo-mock";
import {
  listLockedCropPeriods,
  getCropPeriodLock,
  setCropPeriodLock,
  writeCropHistory,
  CropPeriodConflict,
} from "../crop-history-locks";

const period = (crop_id: string, schedule_period: string) => ({
  crop_id,
  schedule_period,
});
const key = (crop_id: string, schedule_period: string) =>
  JSON.stringify([crop_id, schedule_period]);

describe("crop-history-locks", () => {
  let collections: Record<string, MockCollection>;

  beforeEach(() => {
    collections = {};
  });

  const dbFor = (seed: Record<string, MockCollection> = {}) => {
    collections = { ...seed };
    return mockDb(collections);
  };

  describe("listLockedCropPeriods", () => {
    it("returns schedule_period values for the crop", async () => {
      const db = dbFor({
        crop_history_locks: new MockCollection([
          { _id: key("c1", "2026-01"), crop_id: "c1", schedule_period: "2026-01" },
          { _id: key("c1", "2026-02"), crop_id: "c1", schedule_period: "2026-02" },
          { _id: key("c2", "2026-01"), crop_id: "c2", schedule_period: "2026-01" },
        ]),
      });
      const result = await listLockedCropPeriods(db as never, "c1");
      expect(result).toEqual(["2026-01", "2026-02"]);
    });

    it("returns an empty list when the crop has no locks", async () => {
      const db = dbFor();
      const result = await listLockedCropPeriods(db as never, "c1");
      expect(result).toEqual([]);
    });
  });

  describe("getCropPeriodLock", () => {
    it("reports locked when a lock document exists", async () => {
      const db = dbFor({
        crop_history_locks: new MockCollection([
          { _id: key("c1", "2026-01"), crop_id: "c1", schedule_period: "2026-01" },
        ]),
      });
      const result = await getCropPeriodLock(db as never, period("c1", "2026-01"));
      expect(result).toEqual({ crop_id: "c1", schedule_period: "2026-01", locked: true });
    });

    it("reports unlocked when no lock document exists", async () => {
      const db = dbFor();
      const result = await getCropPeriodLock(db as never, period("c1", "2026-03"));
      expect(result).toEqual({ crop_id: "c1", schedule_period: "2026-03", locked: false });
    });
  });

  describe("setCropPeriodLock", () => {
    it("inserts a lock when locking", async () => {
      const db = dbFor();
      const result = await setCropPeriodLock(db as never, period("c1", "2026-01"), true);
      expect(result).toEqual({ crop_id: "c1", schedule_period: "2026-01", locked: true });
      expect(collections.crop_history_locks.docs).toHaveLength(1);
      expect(collections.crop_history_locks.docs[0]).toMatchObject({
        crop_id: "c1",
        schedule_period: "2026-01",
      });
    });

    it("is idempotent when locking an already locked period", async () => {
      const db = dbFor({
        crop_history_locks: new MockCollection([
          { _id: key("c1", "2026-01"), crop_id: "c1", schedule_period: "2026-01" },
        ]),
      });
      const result = await setCropPeriodLock(db as never, period("c1", "2026-01"), true);
      expect(result.locked).toBe(true);
      expect(collections.crop_history_locks.docs).toHaveLength(1);
    });

    it("removes the lock when unlocking", async () => {
      const db = dbFor({
        crop_history_locks: new MockCollection([
          { _id: key("c1", "2026-01"), crop_id: "c1", schedule_period: "2026-01" },
        ]),
      });
      const result = await setCropPeriodLock(db as never, period("c1", "2026-01"), false);
      expect(result).toEqual({ crop_id: "c1", schedule_period: "2026-01", locked: false });
      expect(collections.crop_history_locks.docs).toHaveLength(0);
    });
  });

  describe("writeCropHistory", () => {
    it("runs the write directly for non-crop_history module types", async () => {
      const db = dbFor();
      const write = vi.fn().mockResolvedValue("done");
      const result = await writeCropHistory(db as never, "blog_post", [{}], write);
      expect(result).toBe("done");
      expect(write).toHaveBeenCalledTimes(1);
      expect(collections.crop_history_write_leases).toBeUndefined();
    });

    it("runs the write for valid crop_history payloads", async () => {
      const db = dbFor();
      const write = vi.fn().mockResolvedValue("ok");
      const result = await writeCropHistory(
        db as never,
        "crop_history",
        [period("c1", "2026-01")],
        write,
      );
      expect(result).toBe("ok");
      expect(write).toHaveBeenCalledTimes(1);
    });

    it("ignores payloads missing required period fields", async () => {
      const db = dbFor();
      const write = vi.fn().mockResolvedValue("ok");
      const result = await writeCropHistory(
        db as never,
        "crop_history",
        [{ schedule_period: "2026-01" }, null, "not-an-object"],
        write,
      );
      expect(result).toBe("ok");
      expect(write).toHaveBeenCalledTimes(1);
    });

    it("throws CropPeriodConflict when a period is locked and does not write", async () => {
      const db = dbFor({
        crop_history_locks: new MockCollection([
          { _id: key("c1", "2026-01"), crop_id: "c1", schedule_period: "2026-01" },
        ]),
      });
      const write = vi.fn();
      await expect(
        writeCropHistory(db as never, "crop_history", [period("c1", "2026-01")], write),
      ).rejects.toThrow(
        'Crop History period "2026-01" is locked. Unlock it before changing its data.',
      );
      expect(write).not.toHaveBeenCalled();
    });

    it("releases held leases after a successful write", async () => {
      const db = dbFor();
      await writeCropHistory(
        db as never,
        "crop_history",
        [period("c1", "2026-01"), period("c2", "2026-02")],
        vi.fn().mockResolvedValue("ok"),
      );
      expect(collections.crop_history_write_leases.docs).toHaveLength(0);
    });

    it("releases held leases after a failed write and rethrows the error", async () => {
      const db = dbFor();
      const write = vi.fn().mockRejectedValue(new Error("boom"));
      await expect(
        writeCropHistory(db as never, "crop_history", [period("c1", "2026-01")], write),
      ).rejects.toThrow("boom");
      expect(collections.crop_history_write_leases.docs).toHaveLength(0);
    });

    it("throws CropPeriodConflict when another writer holds a live lease", async () => {
      const db = dbFor({
        crop_history_write_leases: new MockCollection([
          {
            _id: key("c1", "2026-01"),
            owner: "other-writer",
            // Lease is still live far into the future.
            expiresAt: new Date(Date.now() + 120_000),
          },
        ]),
      });
      const write = vi.fn();
      await expect(
        writeCropHistory(db as never, "crop_history", [period("c1", "2026-01")], write),
      ).rejects.toThrow(CropPeriodConflict);
      expect(write).not.toHaveBeenCalled();
      // The failed writer's lease attempt is not kept.
      expect(
        collections.crop_history_write_leases.docs.filter(
          (doc) => doc.owner !== "other-writer",
        ),
      ).toHaveLength(0);
    });

    it("reclaims an expired lease from a dead writer", async () => {
      const db = dbFor({
        crop_history_write_leases: new MockCollection([
          {
            _id: key("c1", "2026-01"),
            owner: "dead-writer",
            expiresAt: new Date(Date.now() - 1000),
          },
        ]),
      });
      const write = vi.fn().mockResolvedValue("ok");
      await expect(
        writeCropHistory(db as never, "crop_history", [period("c1", "2026-01")], write),
      ).resolves.toBe("ok");
      expect(write).toHaveBeenCalledTimes(1);
      expect(collections.crop_history_write_leases.docs).toHaveLength(0);
    });
  });
});
