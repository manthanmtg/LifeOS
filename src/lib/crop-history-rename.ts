import type { Db } from "mongodb";
import { z } from "zod";

/**
 * Rename a configured Crop History crop: its display `name` and/or its stable
 * `crop_id`. Changing `crop_id` migrates every stored record and period lock
 * so history stays attached to the crop (records join on `payload.crop_id`).
 *
 * Used by both the admin settings route (`/api/crop-history/rename-crop`) and
 * the CLI `run crop-history rename-crop` action.
 */

export const CropRenameInputSchema = z
  .object({
    /** Current crop id (as stored on records). */
    crop_id: z.string().trim().min(1, "Current crop_id is required").max(100),
    /** New stable id. Records and locks are migrated when it changes. */
    new_crop_id: z
      .string()
      .trim()
      .min(1, "New crop id cannot be empty")
      .max(100)
      .optional(),
    /** New display name shown in the UI. */
    name: z.string().trim().min(1, "Name cannot be empty").max(200).optional(),
  })
  .strict()
  .refine(
    (value) => value.new_crop_id !== undefined || value.name !== undefined,
    "Provide new_crop_id and/or name to rename.",
  );

export type CropRenameInput = z.infer<typeof CropRenameInputSchema>;

export class CropNotFoundError extends Error {
  constructor(cropId: string) {
    super(`No configured crop with crop_id "${cropId}".`);
    this.name = "CropNotFoundError";
  }
}

export class CropIdConflictError extends Error {
  constructor(cropId: string) {
    super(`A crop with crop_id "${cropId}" already exists.`);
    this.name = "CropIdConflictError";
  }
}

interface RenameResult {
  crop_id: string;
  name: string;
  previous_crop_id: string;
  records_updated: number;
  locks_updated: number;
  id_changed: boolean;
  name_changed: boolean;
}

interface CropSettingsShape {
  crops?: Array<{ id: string; name: string } & Record<string, unknown>>;
  [key: string]: unknown;
}

export async function renameCrop(
  db: Db,
  input: CropRenameInput,
): Promise<RenameResult> {
  const system = db.collection<{
    _id: string;
    cropHistorySettings?: unknown;
    cropHistoryShares?: { cropId: string }[];
  }>("system");
  const global = await system.findOne({ _id: "global" });
  const settings = (
    global && typeof global.cropHistorySettings === "object"
      ? global.cropHistorySettings
      : {}
  ) as CropSettingsShape;
  const crops = Array.isArray(settings.crops) ? settings.crops : [];

  const index = crops.findIndex((crop) => crop?.id === input.crop_id);
  if (index === -1) throw new CropNotFoundError(input.crop_id);

  const oldId = input.crop_id;
  const newId = input.new_crop_id ?? oldId;
  const idChanged = newId !== oldId;

  if (idChanged && crops.some((crop) => crop?.id === newId)) {
    throw new CropIdConflictError(newId);
  }

  let recordsUpdated = 0;
  let locksUpdated = 0;

  if (idChanged) {
    // Migrate records first so history follows the crop.
    const records = await db.collection("content").updateMany(
      { module_type: "crop_history", "payload.crop_id": oldId },
      {
        $set: {
          "payload.crop_id": newId,
          updated_at: new Date().toISOString(),
        },
      },
    );
    recordsUpdated = records.modifiedCount ?? 0;

    // Lock documents are keyed by `JSON.stringify([crop_id, period])`, and
    // Mongo `_id` is immutable — copy each lock to its new key, then remove
    // the old ones.
    const oldLocks = await db
      .collection<{
        _id: string;
        crop_id: string;
        schedule_period: string;
      }>("crop_history_locks")
      .find({ crop_id: oldId })
      .toArray();
    const lockCollection = db.collection<{
      _id: string;
      crop_id: string;
      schedule_period: string;
    }>("crop_history_locks");
    for (const lock of oldLocks) {
      await lockCollection.updateOne(
        { _id: JSON.stringify([newId, lock.schedule_period]) },
        {
          $set: {
            crop_id: newId,
            schedule_period: lock.schedule_period,
          },
        },
        { upsert: true },
      );
      locksUpdated += 1;
    }
    if (oldLocks.length > 0) {
      await lockCollection.deleteMany({ crop_id: oldId });
    }
  }

  const nextCrops = [...crops];
  const previousName = String(nextCrops[index].name ?? "");
  const nextName = input.name ?? previousName;
  nextCrops[index] = { ...nextCrops[index], id: newId, name: nextName };
  await system.updateOne(
    { _id: "global" },
    {
      $set: { cropHistorySettings: { ...settings, crops: nextCrops } },
      ...(idChanged
        ? { $pull: { cropHistoryShares: { cropId: { $in: [oldId, newId] } } } }
        : {}),
    },
    { upsert: true },
  );

  return {
    crop_id: newId,
    name: nextName,
    previous_crop_id: oldId,
    records_updated: recordsUpdated,
    locks_updated: locksUpdated,
    id_changed: idChanged,
    name_changed: nextName !== previousName,
  };
}
