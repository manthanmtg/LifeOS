import { randomUUID } from "node:crypto";
import type { Db } from "mongodb";
import { CropHistorySchema } from "@/lib/schemas";

export const CropPeriodSchema = CropHistorySchema.pick({
  crop_id: true,
  schedule_period: true,
}).strict();

type CropPeriod = {
  crop_id: string;
  schedule_period: string;
};

type PeriodLock = CropPeriod & { _id: string };
type WriteLease = { _id: string; owner: string; expiresAt: Date };

export class CropPeriodConflict extends Error {}

const locks = (db: Db) => db.collection<PeriodLock>("crop_history_locks");
const leases = (db: Db) =>
  db.collection<WriteLease>("crop_history_write_leases");
const periodKey = (period: CropPeriod) =>
  JSON.stringify([period.crop_id, period.schedule_period]);

export async function listLockedCropPeriods(db: Db, cropId: string) {
  const entries = await locks(db).find({ crop_id: cropId }).toArray();
  return entries.map((entry) => entry.schedule_period);
}

export async function getCropPeriodLock(db: Db, period: CropPeriod) {
  return {
    ...period,
    locked: !!(await locks(db).findOne({ _id: periodKey(period) })),
  };
}

function isDuplicateKey(error: unknown) {
  return error instanceof Error && "code" in error && error.code === 11000;
}

async function withPeriodLeases<T>(
  db: Db,
  keys: string[],
  write: () => Promise<T>,
) {
  const collection = leases(db);
  const owner = randomUUID();
  const held: string[] = [];
  try {
    // Stable ordering keeps moves between two periods consistent.
    for (const key of keys.toSorted()) {
      await collection.findOneAndDelete({
        _id: key,
        expiresAt: { $lte: new Date() },
      });
      try {
        await collection.insertOne({
          _id: key,
          owner,
          expiresAt: new Date(Date.now() + 120_000),
        });
        held.push(key);
      } catch (error) {
        if (!isDuplicateKey(error)) throw error;
        throw new CropPeriodConflict(
          "This crop period is being changed. Try again.",
        );
      }
    }
    return await write();
  } finally {
    await Promise.all(
      held.map(async (key) => {
        try {
          await collection.findOneAndDelete({ _id: key, owner });
        } catch (error) {
          // The lease expires if the process or database becomes unavailable.
          console.error("Failed to release a Crop History write lease", error);
        }
      }),
    );
  }
}

export async function setCropPeriodLock(
  db: Db,
  period: CropPeriod,
  locked: boolean,
) {
  const key = periodKey(period);
  return withPeriodLeases(db, [key], async () => {
    if (locked) {
      try {
        await locks(db).insertOne({ _id: key, ...period });
      } catch (error) {
        if (!isDuplicateKey(error)) throw error;
      }
    } else {
      await locks(db).findOneAndDelete({ _id: key });
    }
    return { ...period, locked };
  });
}

export async function writeCropHistory<T>(
  db: Db,
  moduleType: string,
  payloads: unknown[],
  write: () => Promise<T>,
) {
  if (moduleType !== "crop_history") return write();

  const periods = new Map<string, CropPeriod>();
  for (const payload of payloads) {
    if (!payload || typeof payload !== "object") continue;
    const fields = payload as Partial<CropPeriod>;
    const parsed = CropPeriodSchema.safeParse({
      crop_id: fields.crop_id,
      schedule_period: fields.schedule_period,
    });
    if (parsed.success) periods.set(periodKey(parsed.data), parsed.data);
  }

  return withPeriodLeases(db, [...periods.keys()], async () => {
    for (const period of periods.values()) {
      if ((await getCropPeriodLock(db, period)).locked) {
        throw new CropPeriodConflict(
          `Crop History period "${period.schedule_period}" is locked. Unlock it before changing its data.`,
        );
      }
    }
    return write();
  });
}
