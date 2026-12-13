import "server-only";
import { createHash, createHmac, randomBytes } from "node:crypto";
import type { Db } from "mongodb";
import type { ModuleSettings } from "@/modules/crop-history/AdminView";

type Pair = {
  cropId: string;
  nonce: string;
  tokenHash: string;
  revision: string;
  paused: boolean;
  includeNotes: boolean;
  createdAt: string;
};
type Global = {
  _id: string;
  cropHistoryShares?: Pair[];
  cropHistoryShareEpoch?: string;
  cropHistorySettings?: ModuleSettings;
  moduleRegistry?: Record<string, { enabled: boolean }>;
};
export const sharingEnabled = () =>
  process.env.CROP_HISTORY_SHARING_ENABLED === "true";
const system = (db: Db) => db.collection<Global>("system");
const control = (db: Db) =>
  db.collection<{ _id: string }>("crop_history_share_control");
const random = () => randomBytes(32).toString("base64url");
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
function derive(nonce: string) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new ShareError(503, "Signing key unavailable.");
  return createHmac("sha256", secret)
    .update("crop-history-share:v1:" + nonce)
    .digest("base64url");
}
export class ShareError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function stripSharing<T extends Record<string, unknown>>(doc: T) {
  const copy = { ...doc };
  delete copy.cropHistoryShares;
  delete copy.cropHistoryShareEpoch;
  return copy;
}
export async function restoring(db: Db) {
  return Boolean(await control(db).findOne({ _id: "restore" }));
}

export async function withRestoreGuard(db: Db, replace: () => Promise<void>) {
  try {
    await control(db).insertOne({ _id: "restore" });
  } catch (error) {
    if ((error as { code?: number })?.code === 11000)
      throw new ShareError(503, "A restore is already running.");
    throw error;
  }
  const revoke = () =>
    system(db).updateOne(
      { _id: "global" },
      { $set: { cropHistoryShares: [], cropHistoryShareEpoch: random() } },
    );
  try {
    await revoke();
    await replace();
  } finally {
    // Fail closed if cleanup itself fails. A stopped restore needs operator recovery.
    await revoke();
    await control(db).deleteOne({ _id: "restore" });
  }
}

function describe(pair: Pair) {
  const token = derive(pair.nonce);
  const path = "/shared/crop-history/" + token;
  return {
    revision: pair.revision,
    createdAt: pair.createdAt,
    includeNotes: pair.includeNotes,
    status: pair.paused ? "paused" : "active",
    ...(!pair.paused && digest(token) === pair.tokenHash
      ? { easyReadPath: path + "/easy", spreadsheetPath: path }
      : {}),
  };
}
const projection = {
  cropHistorySettings: 1,
  cropHistoryShares: 1,
  cropHistoryShareEpoch: 1,
  "moduleRegistry.crop-history.enabled": 1,
};
export async function authorize(db: Db, token: string) {
  if (
    !sharingEnabled() ||
    !process.env.JWT_SECRET ||
    !/^[\w-]{43}$/.test(token) ||
    (await restoring(db))
  )
    return null;
  const tokenHash = digest(token);
  const doc = await system(db).findOne(
    {
      _id: "global",
      cropHistoryShares: { $elemMatch: { tokenHash, paused: false } },
    },
    { projection },
  );
  const pair = doc?.cropHistoryShares?.find(
    (p) => p.tokenHash === tokenHash && p.paused === false,
  );
  const settings = doc?.cropHistorySettings;
  if (
    !pair ||
    !settings ||
    doc?.moduleRegistry?.["crop-history"]?.enabled !== true ||
    derive(pair.nonce) !== token
  )
    return null;
  const crops = settings.crops.filter((c) => c.id === pair.cropId);
  if (crops.length !== 1) return null;
  return {
    crop: crops[0],
    areas: settings.sources,
    revision: pair.revision,
    includeNotes: pair.includeNotes === true,
    epoch: doc.cropHistoryShareEpoch,
  };
}
type Change = {
  cropId: string;
  revision?: string;
  paused?: boolean;
  includeNotes?: boolean;
};
export async function manage(db: Db, method: string, input: Change) {
  const { cropId, revision } = input;
  const coll = system(db);
  const doc = await coll.findOne({ _id: "global" }, { projection });
  if (!sharingEnabled() || (await restoring(db)))
    throw new ShareError(503, "Sharing is temporarily unavailable.");
  if (
    doc?.cropHistorySettings?.crops?.filter((c) => c.id === cropId).length !== 1
  )
    throw new ShareError(404, "Crop not found.");
  const pair = doc.cropHistoryShares?.find((p) => p.cropId === cropId);
  const filter = {
    _id: "global",
    "cropHistorySettings.crops.id": cropId,
    cropHistoryShareEpoch: doc.cropHistoryShareEpoch ?? { $exists: false },
  };
  const conflict = new ShareError(
    409,
    "Sharing changed. Reload the current links.",
  );
  if (method === "GET") return pair ? describe(pair) : null;
  if (method === "POST") {
    if (pair) throw conflict;
    const saved = await db.collection("content").findOne(
      {
        module_type: "crop_history",
        "payload.crop_id": cropId,
        "payload.schedule_period": { $type: "string", $ne: "" },
      },
      { projection: { _id: 1 } },
    );
    if (!saved)
      throw new ShareError(
        422,
        "Save at least one season before creating links.",
      );
    const nonce = random();
    const next: Pair = {
      cropId,
      nonce,
      tokenHash: digest(derive(nonce)),
      createdAt: new Date().toISOString(),
      revision: random(),
      includeNotes: input.includeNotes === true,
      paused: false,
    };
    const result = await coll.updateOne(
      { ...filter, "cropHistoryShares.cropId": { $ne: cropId } },
      { $push: { cropHistoryShares: next } },
    );
    if (!result.matchedCount) throw conflict;
    return describe(next);
  }
  if (!pair) throw new ShareError(404, "Links not found.");
  if (!revision || pair.revision !== revision) throw conflict;
  const expected = { cropId, revision };
  const next = {
    ...pair,
    paused: input.paused ?? pair.paused,
    includeNotes: input.includeNotes ?? pair.includeNotes,
    revision: random(),
  };
  const result = await coll.updateOne(
    { ...filter, cropHistoryShares: { $elemMatch: expected } },
    method === "DELETE"
      ? { $pull: { cropHistoryShares: expected } }
      : { $set: { "cropHistoryShares.$[pair]": next } },
    method === "DELETE"
      ? {}
      : {
          arrayFilters: [{ "pair.cropId": cropId, "pair.revision": revision }],
        },
  );
  if (!result.matchedCount) throw conflict;
  return method === "DELETE" ? null : describe(next);
}
