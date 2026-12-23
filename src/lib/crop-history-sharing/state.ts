import "server-only";
import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { isReaderView, launchKey } from "./launch";
import type { Db } from "mongodb";
import type { ModuleSettings } from "@/modules/crop-history/AdminView";

type Pair = {
  nonce: string;
  tokenHash: string;
  revision: string;
  paused: boolean;
  includeNotes: boolean;
  createdAt: string;
};
type Global = {
  _id: string;
  cropHistoryShare?: Pair;
  cropHistoryShareEpoch?: string;
  cropHistorySettings?: ModuleSettings;
  moduleRegistry?: Record<string, { enabled: boolean }>;
};
export const sharingEnabled = () =>
  (process.env.CROP_HISTORY_SHARING_ENABLED ?? "true") === "true";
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
    .update("crop-history-share:all:v2:" + nonce)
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
  delete copy.cropHistoryShare;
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
      {
        $unset: { cropHistoryShare: "", cropHistoryShares: "" },
        $set: { cropHistoryShareEpoch: random() },
      },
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
  cropHistoryShare: 1,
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
      "cropHistoryShare.tokenHash": tokenHash,
      "cropHistoryShare.paused": false,
    },
    { projection },
  );
  const pair = doc?.cropHistoryShare;
  const settings = doc?.cropHistorySettings;
  if (
    !pair ||
    pair.paused !== false ||
    pair.tokenHash !== tokenHash ||
    !settings ||
    doc?.moduleRegistry?.["crop-history"]?.enabled !== true ||
    derive(pair.nonce) !== token
  )
    return null;

  return {
    crops: settings.crops ?? [],
    areas: settings.sources ?? [],
    revision: pair.revision,
    includeNotes: pair.includeNotes === true,
    epoch: doc.cropHistoryShareEpoch,
  };
}
// A browser that installed an earlier link cannot follow a replacement pair.
export async function resumeReader(db: Db, cookie: string) {
  const [view, key, ...rest] = cookie.split(".");
  if (
    !isReaderView(view) ||
    !/^[\w-]{43}$/.test(key ?? "") ||
    rest.length ||
    !sharingEnabled() ||
    !process.env.JWT_SECRET
  )
    return null;
  const doc = await system(db).findOne(
    { _id: "global" },
    { projection: { "cropHistoryShare.nonce": 1 } },
  );
  const nonce = doc?.cropHistoryShare?.nonce;
  if (!nonce) return null;
  const token = derive(nonce);
  if (
    !timingSafeEqual(Buffer.from(launchKey(token)), Buffer.from(key)) ||
    !(await authorize(db, token))
  )
    return null;
  return (
    "/shared/crop-history/" + token + (view === "spreadsheet" ? "" : "/" + view)
  );
}

type Change = {
  revision?: string;
  paused?: boolean;
  includeNotes?: boolean;
};
export async function manage(db: Db, method: string, input: Change) {
  const { revision } = input;
  const coll = system(db);
  const doc = await coll.findOne({ _id: "global" }, { projection });
  if (!sharingEnabled() || (await restoring(db)))
    throw new ShareError(503, "Sharing is temporarily unavailable.");
  if (!doc) throw new ShareError(503, "Crop History is unavailable.");
  const pair = doc.cropHistoryShare;
  const filter = {
    _id: "global",
    cropHistoryShareEpoch: doc.cropHistoryShareEpoch ?? { $exists: false },
  };
  const conflict = new ShareError(
    409,
    "Sharing changed. Reload the current links.",
  );
  if (method === "GET") return pair ? describe(pair) : null;
  if (method === "POST") {
    if (pair) throw conflict;
    const crops = doc.cropHistorySettings?.crops ?? [];
    const saved = await db.collection("content").findOne(
      {
        module_type: "crop_history",
        "payload.crop_id": { $in: crops.map((c) => c.id) },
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
      nonce,
      tokenHash: digest(derive(nonce)),
      createdAt: new Date().toISOString(),
      revision: random(),
      includeNotes: input.includeNotes === true,
      paused: false,
    };
    const result = await coll.updateOne(
      {
        ...filter,
        "cropHistorySettings.crops": crops,
        cropHistoryShare: { $exists: false },
      },
      // Old crop-specific tokens can never authorize the whole module.
      { $set: { cropHistoryShare: next }, $unset: { cropHistoryShares: "" } },
    );
    if (!result.matchedCount) throw conflict;
    return describe(next);
  }
  if (!pair) throw new ShareError(404, "Links not found.");
  if (!revision || pair.revision !== revision) throw conflict;

  const next = {
    ...pair,
    paused: input.paused ?? pair.paused,
    includeNotes: input.includeNotes ?? pair.includeNotes,
    revision: random(),
  };
  const result = await coll.updateOne(
    { ...filter, "cropHistoryShare.revision": revision },
    method === "DELETE"
      ? { $unset: { cropHistoryShare: "" } }
      : { $set: { cropHistoryShare: next } },
  );
  if (!result.matchedCount) throw conflict;
  return method === "DELETE" ? null : describe(next);
}
