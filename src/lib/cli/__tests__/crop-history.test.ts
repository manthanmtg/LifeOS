/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createCropHistoryAdapter } from "../adapters/crop-history";
import { MockCollection, mockDb } from "./mongo-mock";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
  default: vi.fn(),
}));

describe("crop-history adapter", () => {
  let content: MockCollection;
  let db: any;
  let adapter: ReturnType<typeof createCropHistoryAdapter>;

  beforeEach(() => {
    vi.clearAllMocks();
    content = new MockCollection();
    db = mockDb({ content }) as any;
    adapter = createCropHistoryAdapter();
  });

  it("shares period locks across CRUD and lock actions", async () => {
    const identity = { crop_id: "cotton", schedule_period: "2025-26" };
    const ctx = { db, query: new URLSearchParams(), body: { input: identity } };
    const created = await adapter.create(ctx);
    const record = {
      ...ctx,
      id: created.data.id,
      body: { version: created.data.version, input: { notes: "Edited" } },
    };

    await adapter["lock-period"](ctx);
    const status = await adapter["period-lock-status"]({
      ...ctx,
      query: new URLSearchParams(identity),
    });
    expect(status.data).toEqual({ ...identity, locked: true });
    for (const write of [
      () => adapter.create(ctx),
      () => adapter.update(record),
      () => adapter.delete(record),
    ]) {
      await expect(write()).rejects.toMatchObject({
        failure: { status: 409, code: "CONFLICT" },
      });
    }

    const other = await adapter.create({
      ...ctx,
      body: { input: { ...identity, schedule_period: "2026-27" } },
    });
    await expect(
      adapter.update({
        ...ctx,
        id: other.data.id,
        body: { version: other.data.version, input: identity },
      }),
    ).rejects.toMatchObject({ failure: { status: 409, code: "CONFLICT" } });

    await adapter["unlock-period"](ctx);
    await expect(adapter.update(record)).resolves.toMatchObject({
      data: { payload: { notes: "Edited" } },
    });
  });

  it("filters crop history records by crop_id, schedule_period, and search", async () => {
    await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          crop_id: "wheat-2026",
          schedule_period: "2026-Q4",
          notes: "Initial sowing in north plot",
          summary_data: { yield_kg: 1200 },
        },
      },
    });
    await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          crop_id: "rice-2026",
          schedule_period: "2026-Q3",
          notes: "Monsoon harvest",
        },
      },
    });

    const filtered = await adapter.list({
      db,
      query: new URLSearchParams({
        crop_id: "wheat-2026",
        schedule_period: "2026-Q4",
      }),
      body: null,
    });
    expect(filtered.data).toHaveLength(1);
    expect((filtered.data[0].payload as any).crop_id).toBe("wheat-2026");

    const bySearch = await adapter.list({
      db,
      query: new URLSearchParams({ search: "north plot" }),
      body: null,
    });
    expect(bySearch.data).toHaveLength(1);

    await expect(
      adapter.list({
        db,
        query: new URLSearchParams({ bogus: "x" }),
        body: null,
      }),
    ).rejects.toMatchObject({
      failure: { status: 400, code: "INVALID_INPUT" },
    });
  });

  describe("rename-crop", () => {
    // Fresh deep copy per test — rename mutates the settings doc in place.
    const systemSeed = () => ({
      _id: "global",
      cropHistorySettings: {
        crops: [
          { id: "pepper", name: "Areca", scheduleType: "yearly" },
          { id: "coffee", name: "Coffee", scheduleType: "yearly" },
        ],
        sources: [{ id: "main", name: "Main Plot" }],
      },
    });

    beforeEach(() => {
      db = mockDb({
        content,
        system: new MockCollection([systemSeed()]),
      }) as any;
      adapter = createCropHistoryAdapter();
    });

    it("renames a crop id, migrating records and period locks", async () => {
      const created = await adapter.create({
        db,
        query: new URLSearchParams(),
        body: {
          input: { crop_id: "pepper", schedule_period: "2025-26" },
        },
      });
      await adapter["lock-period"]({
        db,
        query: new URLSearchParams(),
        body: { input: { crop_id: "pepper", schedule_period: "2025-26" } },
      });

      const write = vi.spyOn(db.collection("system"), "updateOne");
      const result = await adapter["rename-crop"]({
        db,
        query: new URLSearchParams(),
        body: {
          input: { crop_id: "pepper", new_crop_id: "areca", name: "Areca" },
        },
      });
      expect(result.data).toMatchObject({
        crop_id: "areca",
        previous_crop_id: "pepper",
        name: "Areca",
        records_updated: 1,
        locks_updated: 1,
        id_changed: true,
      });

      // Records moved to the new id.
      const listed = await adapter.list({
        db,
        query: new URLSearchParams({ crop_id: "areca" }),
        body: null,
      });
      expect(listed.data).toHaveLength(1);
      expect((listed.data[0].payload as any).crop_id).toBe("areca");
      expect(listed.data[0].id).toBe(created.data.id);

      // The lock followed the crop.
      const status = await adapter["period-lock-status"]({
        db,
        query: new URLSearchParams({
          crop_id: "areca",
          schedule_period: "2025-26",
        }),
        body: null,
      });
      expect(status.data).toMatchObject({ crop_id: "areca", locked: true });

      expect(write).toHaveBeenCalledWith(
        { _id: "global" },
        expect.objectContaining({
          $pull: {
            cropHistoryShares: { cropId: { $in: ["pepper", "areca"] } },
          },
        }),
        expect.anything(),
      );
      // Settings now point at the new id.
      const system = db.collection("system").docs[0];
      expect(system.cropHistorySettings.crops[0]).toMatchObject({
        id: "areca",
        name: "Areca",
      });
      expect(system.cropHistorySettings.sources).toHaveLength(1);
    });

    it("changes only the display name when asked", async () => {
      const write = vi.spyOn(db.collection("system"), "updateOne");
      await adapter.create({
        db,
        query: new URLSearchParams(),
        body: { input: { crop_id: "pepper", schedule_period: "2025-26" } },
      });

      const result = await adapter["rename-crop"]({
        db,
        query: new URLSearchParams(),
        body: { input: { crop_id: "pepper", name: "Areca Plantation" } },
      });
      expect(result.data).toMatchObject({
        crop_id: "pepper",
        name: "Areca Plantation",
        id_changed: false,
        name_changed: true,
        records_updated: 0,
      });
      expect(write.mock.calls[0][1]).not.toHaveProperty("$pull");
      expect(
        db.collection("system").docs[0].cropHistorySettings.crops[0],
      ).toMatchObject({ id: "pepper", name: "Areca Plantation" });
    });

    it("rejects a new id owned by another crop", async () => {
      await expect(
        adapter["rename-crop"]({
          db,
          query: new URLSearchParams(),
          body: { input: { crop_id: "pepper", new_crop_id: "coffee" } },
        }),
      ).rejects.toMatchObject({
        failure: { status: 409, code: "CONFLICT" },
      });
    });

    it("rejects unknown crop ids", async () => {
      await expect(
        adapter["rename-crop"]({
          db,
          query: new URLSearchParams(),
          body: { input: { crop_id: "mango", new_crop_id: "areca" } },
        }),
      ).rejects.toMatchObject({
        failure: { status: 404, code: "RECORD_NOT_FOUND" },
      });
    });

    it("requires new_crop_id or name", async () => {
      await expect(
        adapter["rename-crop"]({
          db,
          query: new URLSearchParams(),
          body: { input: { crop_id: "pepper" } },
        }),
      ).rejects.toMatchObject({
        failure: { status: 422, code: "VALIDATION_FAILED" },
      });
      await expect(
        adapter["rename-crop"]({
          db,
          query: new URLSearchParams(),
          body: { input: { crop_id: "pepper", bogus: true } },
        }),
      ).rejects.toMatchObject({
        failure: { status: 422, code: "VALIDATION_FAILED" },
      });
    });

    it("migrates every period of the renamed crop without touching anything else", async () => {
      // Rich pepper payload whose non-id data must survive byte-for-byte.
      const pepperPayload = {
        crop_id: "pepper",
        schedule_period: "2025-26",
        source_data: { main: { weight: 42 }, annexe: { weight: 7.5 } },
        summary_data: { avg_price: 55.5 },
        notes: "Harvest notes kept intact",
      };
      const pepperDoc = await adapter.create({
        db,
        query: new URLSearchParams(),
        body: { input: pepperPayload },
      });
      await adapter.create({
        db,
        query: new URLSearchParams(),
        body: { input: { crop_id: "pepper", schedule_period: "2026-27" } },
      });

      // A sibling crop's record, an unrelated module record, and a
      // sibling crop's lock must all be untouched by the migration.
      const coffeePayload = {
        crop_id: "coffee",
        schedule_period: "2025-26",
        notes: "coffee stays put",
      };
      await adapter.create({
        db,
        query: new URLSearchParams(),
        body: { input: coffeePayload },
      });
      content.insertOne({
        module_type: "expense",
        payload: { amount: 120, description: "unrelated" },
        is_public: false,
      });
      await adapter["lock-period"]({
        db,
        query: new URLSearchParams(),
        body: { input: { crop_id: "coffee", schedule_period: "2025-26" } },
      });

      const result = await adapter["rename-crop"]({
        db,
        query: new URLSearchParams(),
        body: { input: { crop_id: "pepper", new_crop_id: "areca" } },
      });
      expect(result.data).toMatchObject({
        records_updated: 2,
        locks_updated: 0,
      });

      const docs = content.docs;
      // Every pepper record moved, across all its periods.
      expect(
        docs
          .filter((d) => d.module_type === "crop_history")
          .map((d) => d.payload.crop_id),
      ).toEqual(["areca", "areca", "coffee"]);

      const migrated = docs.find(
        (d) =>
          d.payload.schedule_period === "2025-26" &&
          d.payload.crop_id === "areca",
      );
      // Same record identity — only the payload id changed, not the doc.
      expect(String(migrated?._id)).toBe(pepperDoc.data.id);
      // Only the id changed — all measured data is preserved exactly.
      expect(migrated?.payload).toEqual({
        ...pepperPayload,
        crop_id: "areca",
      });

      // Unrelated records are bit-identical.
      const expense = docs.find((d) => d.module_type === "expense");
      expect(expense?.payload).toEqual({
        amount: 120,
        description: "unrelated",
      });
      const coffee = docs.find((d) => d.payload?.notes === "coffee stays put");
      expect(coffee?.payload).toEqual({
        ...coffeePayload,
        source_data: {},
        summary_data: {},
      });

      // Sibling crop's lock still held; settings keep the other crop intact.
      const coffeeLock = await adapter["period-lock-status"]({
        db,
        query: new URLSearchParams({
          crop_id: "coffee",
          schedule_period: "2025-26",
        }),
        body: null,
      });
      expect(coffeeLock.data).toMatchObject({
        crop_id: "coffee",
        locked: true,
      });

      const settings = (
        db.collection("system").docs[0] as {
          cropHistorySettings: {
            crops: Array<Record<string, unknown>>;
            sources: Array<Record<string, unknown>>;
          };
        }
      ).cropHistorySettings;
      expect(settings.crops).toEqual([
        { id: "areca", name: "Areca", scheduleType: "yearly" },
        { id: "coffee", name: "Coffee", scheduleType: "yearly" },
      ]);
      expect(settings.sources).toEqual([{ id: "main", name: "Main Plot" }]);
    });

    it("moves only the renamed crop's period locks", async () => {
      await adapter.create({
        db,
        query: new URLSearchParams(),
        body: { input: { crop_id: "pepper", schedule_period: "2025-26" } },
      });
      await adapter.create({
        db,
        query: new URLSearchParams(),
        body: { input: { crop_id: "pepper", schedule_period: "2026-27" } },
      });
      await adapter["lock-period"]({
        db,
        query: new URLSearchParams(),
        body: { input: { crop_id: "pepper", schedule_period: "2025-26" } },
      });
      await adapter["lock-period"]({
        db,
        query: new URLSearchParams(),
        body: { input: { crop_id: "coffee", schedule_period: "2026-27" } },
      });

      const locks: MockCollection = db.collection("crop_history_locks");
      expect(locks.docs).toHaveLength(2);

      await adapter["rename-crop"]({
        db,
        query: new URLSearchParams(),
        body: { input: { crop_id: "pepper", new_crop_id: "areca" } },
      });

      // Old pepper lock gone, its period still locked under the new id,
      // and the coffee lock untouched.
      const lockIds = locks.docs.map((d) => d._id);
      expect(lockIds).toHaveLength(2);
      expect(lockIds).not.toContain(JSON.stringify(["pepper", "2025-26"]));
      expect(lockIds).toContain(JSON.stringify(["areca", "2025-26"]));
      expect(lockIds).toContain(JSON.stringify(["coffee", "2026-27"]));
      const arecaLock = locks.docs.find((d) => d.crop_id === "areca");
      expect(arecaLock).toMatchObject({
        crop_id: "areca",
        schedule_period: "2025-26",
      });
      const pepperLeftover = locks.docs.filter((d) => d.crop_id === "pepper");
      expect(pepperLeftover).toHaveLength(0);
    });
  });
});
