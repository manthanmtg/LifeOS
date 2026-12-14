/** @vitest-environment node */
import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { mockDb, MockCollection } from "@/lib/cli/__tests__/mongo-mock";
import {
  CropRenameInputSchema,
  CropNotFoundError,
  CropIdConflictError,
  renameCrop,
} from "../crop-history-rename";

const lockKey = (cropId: string, period: string) =>
  JSON.stringify([cropId, period]);

describe("crop-history-rename", () => {
  let collections: Record<string, MockCollection>;

  beforeEach(() => {
    collections = {};
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const dbFor = (seed: Record<string, MockCollection> = {}) => {
    collections = { ...seed };
    return mockDb(collections);
  };

  describe("CropRenameInputSchema", () => {
    it("accepts renaming display name, crop_id, or both and trims whitespace", () => {
      expect(
        CropRenameInputSchema.parse({
          crop_id: "  wheat-1 ",
          name: " Winter Wheat ",
        }),
      ).toEqual({ crop_id: "wheat-1", name: "Winter Wheat" });

      expect(
        CropRenameInputSchema.parse({
          crop_id: "wheat-1",
          new_crop_id: " wheat-2 ",
        }),
      ).toEqual({ crop_id: "wheat-1", new_crop_id: "wheat-2" });

      expect(
        CropRenameInputSchema.parse({
          crop_id: "wheat-1",
          new_crop_id: "wheat-2",
          name: "Spring Wheat",
        }),
      ).toEqual({
        crop_id: "wheat-1",
        new_crop_id: "wheat-2",
        name: "Spring Wheat",
      });
    });

    it("rejects payloads missing both new_crop_id and name", () => {
      const parsed = CropRenameInputSchema.safeParse({ crop_id: "wheat-1" });
      expect(parsed.success).toBe(false);
    });

    it("rejects empty strings after trimming and unknown fields", () => {
      expect(
        CropRenameInputSchema.safeParse({
          crop_id: "   ",
          name: "Wheat",
        }).success,
      ).toBe(false);

      expect(
        CropRenameInputSchema.safeParse({
          crop_id: "wheat-1",
          name: "   ",
        }).success,
      ).toBe(false);

      expect(
        CropRenameInputSchema.safeParse({
          crop_id: "wheat-1",
          name: "Wheat",
          extra: true,
        }).success,
      ).toBe(false);
    });
  });

  describe("renameCrop", () => {
    it("throws CropNotFoundError when global settings or crop is missing", async () => {
      const emptyDb = dbFor();
      await expect(
        renameCrop(emptyDb as never, { crop_id: "missing", name: "New" }),
      ).rejects.toThrow(CropNotFoundError);

      const otherCropsDb = dbFor({
        system: new MockCollection([
          {
            _id: "global",
            cropHistorySettings: {
              crops: [{ id: "corn", name: "Corn" }],
            },
          },
        ]),
      });
      await expect(
        renameCrop(otherCropsDb as never, { crop_id: "missing", name: "New" }),
      ).rejects.toThrow('No configured crop with crop_id "missing".');
    });

    it("throws CropIdConflictError when new_crop_id already exists on another crop", async () => {
      const db = dbFor({
        system: new MockCollection([
          {
            _id: "global",
            cropHistorySettings: {
              crops: [
                { id: "wheat", name: "Wheat" },
                { id: "corn", name: "Corn" },
              ],
            },
          },
        ]),
      });

      await expect(
        renameCrop(db as never, { crop_id: "wheat", new_crop_id: "corn" }),
      ).rejects.toThrow(CropIdConflictError);
    });

    it("updates only the display name without touching records or locks", async () => {
      const db = dbFor({
        system: new MockCollection([
          {
            _id: "global",
            cropHistorySettings: {
              defaultUnit: "kg",
              crops: [
                { id: "wheat", name: "Wheat", color: "accent" },
                { id: "corn", name: "Corn" },
              ],
            },
          },
        ]),
        content: new MockCollection([
          {
            _id: "r1",
            module_type: "crop_history",
            payload: { crop_id: "wheat", yield: 10 },
            updated_at: "2026-01-01T00:00:00.000Z",
          },
        ]),
        crop_history_locks: new MockCollection([
          {
            _id: lockKey("wheat", "2026-01"),
            crop_id: "wheat",
            schedule_period: "2026-01",
          },
        ]),
      });

      const result = await renameCrop(db as never, {
        crop_id: "wheat",
        name: "Winter Wheat",
      });

      expect(result).toEqual({
        crop_id: "wheat",
        name: "Winter Wheat",
        previous_crop_id: "wheat",
        records_updated: 0,
        locks_updated: 0,
        id_changed: false,
        name_changed: true,
      });

      const globalDoc = await collections.system.findOne({ _id: "global" });
      expect(globalDoc?.cropHistorySettings).toEqual({
        defaultUnit: "kg",
        crops: [
          { id: "wheat", name: "Winter Wheat", color: "accent" },
          { id: "corn", name: "Corn" },
        ],
      });
      expect(collections.content.docs[0].updated_at).toBe(
        "2026-01-01T00:00:00.000Z",
      );
      expect(collections.crop_history_locks.docs[0].crop_id).toBe("wheat");
    });

    it("reports name_changed=false and id_changed=false when inputs match existing values", async () => {
      const db = dbFor({
        system: new MockCollection([
          {
            _id: "global",
            cropHistorySettings: {
              crops: [{ id: "wheat", name: "Wheat" }],
            },
          },
        ]),
      });

      const result = await renameCrop(db as never, {
        crop_id: "wheat",
        new_crop_id: "wheat",
        name: "Wheat",
      });

      expect(result).toEqual({
        crop_id: "wheat",
        name: "Wheat",
        previous_crop_id: "wheat",
        records_updated: 0,
        locks_updated: 0,
        id_changed: false,
        name_changed: false,
      });
    });

    it("migrates crop_id across settings, matching content records, and period locks", async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-12-14T05:00:00.000Z"));

      const db = dbFor({
        system: new MockCollection([
          {
            _id: "global",
            cropHistorySettings: {
              crops: [
                { id: "wheat", name: "Wheat" },
                { id: "corn", name: "Corn" },
              ],
            },
          },
        ]),
        content: new MockCollection([
          {
            _id: "r1",
            module_type: "crop_history",
            payload: { crop_id: "wheat", yield: 10 },
            updated_at: "2026-01-01T00:00:00.000Z",
          },
          {
            _id: "r2",
            module_type: "crop_history",
            payload: { crop_id: "wheat", yield: 12 },
            updated_at: "2026-01-02T00:00:00.000Z",
          },
          {
            _id: "r3",
            module_type: "crop_history",
            payload: { crop_id: "corn", yield: 8 },
            updated_at: "2026-01-02T00:00:00.000Z",
          },
          {
            _id: "r4",
            module_type: "expense",
            payload: { crop_id: "wheat", amount: 100 },
            updated_at: "2026-01-02T00:00:00.000Z",
          },
        ]),
        crop_history_locks: new MockCollection([
          {
            _id: lockKey("wheat", "2026-01"),
            crop_id: "wheat",
            schedule_period: "2026-01",
          },
          {
            _id: lockKey("wheat", "2026-02"),
            crop_id: "wheat",
            schedule_period: "2026-02",
          },
          {
            _id: lockKey("corn", "2026-01"),
            crop_id: "corn",
            schedule_period: "2026-01",
          },
        ]),
      });

      const result = await renameCrop(db as never, {
        crop_id: "wheat",
        new_crop_id: "winter-wheat",
      });

      expect(result).toEqual({
        crop_id: "winter-wheat",
        name: "Wheat",
        previous_crop_id: "wheat",
        records_updated: 2,
        locks_updated: 2,
        id_changed: true,
        name_changed: false,
      });

      const r1 = await collections.content.findOne({ _id: "r1" });
      const r2 = await collections.content.findOne({ _id: "r2" });
      const r3 = await collections.content.findOne({ _id: "r3" });
      const r4 = await collections.content.findOne({ _id: "r4" });

      expect(r1?.payload.crop_id).toBe("winter-wheat");
      expect(r1?.updated_at).toBe("2026-12-14T05:00:00.000Z");
      expect(r2?.payload.crop_id).toBe("winter-wheat");
      expect(r3?.payload.crop_id).toBe("corn");
      expect(r4?.payload.crop_id).toBe("wheat");
      expect(r4?.updated_at).toBe("2026-01-02T00:00:00.000Z");

      expect(collections.crop_history_locks.docs).toEqual([
        {
          _id: lockKey("corn", "2026-01"),
          crop_id: "corn",
          schedule_period: "2026-01",
        },
        {
          _id: lockKey("winter-wheat", "2026-01"),
          crop_id: "winter-wheat",
          schedule_period: "2026-01",
        },
        {
          _id: lockKey("winter-wheat", "2026-02"),
          crop_id: "winter-wheat",
          schedule_period: "2026-02",
        },
      ]);
    });

    it("updates both crop_id and name when both are provided", async () => {
      const db = dbFor({
        system: new MockCollection([
          {
            _id: "global",
            cropHistorySettings: {
              crops: [{ id: "wheat", name: "Wheat" }],
            },
          },
        ]),
        content: new MockCollection([
          {
            _id: "r1",
            module_type: "crop_history",
            payload: { crop_id: "wheat", yield: 5 },
            updated_at: "2026-01-01T00:00:00.000Z",
          },
        ]),
      });

      const result = await renameCrop(db as never, {
        crop_id: "wheat",
        new_crop_id: "durum-wheat",
        name: "Durum Wheat",
      });

      expect(result).toEqual({
        crop_id: "durum-wheat",
        name: "Durum Wheat",
        previous_crop_id: "wheat",
        records_updated: 1,
        locks_updated: 0,
        id_changed: true,
        name_changed: true,
      });

      const globalDoc = await collections.system.findOne({ _id: "global" });
      expect(globalDoc?.cropHistorySettings.crops).toEqual([
        { id: "durum-wheat", name: "Durum Wheat" },
      ]);
    });
  });
});
