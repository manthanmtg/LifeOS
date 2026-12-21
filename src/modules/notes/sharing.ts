import "server-only";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { ObjectId, type Db } from "mongodb";
import { conditionFilter, recordVersion } from "@/lib/cli/version";
import { activeNotes, notes, type NoteDocument } from "./store";

type Share = NonNullable<NoteDocument["noteShare"]>;
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");

// A signed URL can be copied again without storing its bearer token.
function tokenFor(id: ObjectId, share: Pick<Share, "revision" | "expiresAt">) {
  const key = process.env.JWT_SECRET;
  if (!key) throw new Error("Signing unavailable");
  return createHmac("sha256", key)
    .update(`note-share:v1:${id}:${share.revision}:${share.expiresAt}`)
    .digest("base64url");
}
async function enabled(db: Db) {
  const config = await db
    .collection<{
      _id: string;
      moduleRegistry?: { notes?: { enabled?: boolean } };
    }>("system")
    .findOne(
      { _id: "global" },
      { projection: { "moduleRegistry.notes.enabled": 1 } },
    );
  return !!config && config.moduleRegistry?.notes?.enabled !== false;
}

export async function readSharedNote(db: Db, token: string) {
  if (
    !/^[\w-]{43}$/.test(token) ||
    !process.env.JWT_SECRET ||
    !(await enabled(db))
  )
    return null;
  const doc = await notes(db).findOne(
    {
      ...activeNotes,
      "noteShare.tokenHash": digest(token),
      "noteShare.expiresAt": { $gt: new Date().toISOString() },
    },
    { projection: { "payload.name": 1, "payload.body": 1, noteShare: 1 } },
  );
  const share = doc?.noteShare;
  if (
    !doc ||
    !share ||
    !(Date.parse(share.expiresAt) > Date.now()) ||
    tokenFor(doc._id, share) !== token
  )
    return null;
  return {
    name: doc.payload.name,
    body: doc.payload.body,
    expiresAt: share.expiresAt,
  };
}

type Command =
  | { method: "GET" }
  | { method: "POST"; expiresAt: string; version: string | null }
  | { method: "DELETE"; revision: string };
export async function manageShare(db: Db, id: string, command: Command) {
  const filter = { _id: new ObjectId(id), ...activeNotes };
  if (command.method === "DELETE") {
    const revoked = await notes(db).updateOne(
      { ...filter, "noteShare.revision": command.revision },
      { $set: { noteShare: null } },
    );
    return revoked.matchedCount
      ? { data: null }
      : { status: 409, error: "The link changed. Reopen sharing." };
  }
  if (!(await enabled(db))) return { status: 403, error: "Notes is disabled." };
  const doc = await notes(db).findOne(filter, {
    projection: { blobs: 0, revisions: 0 },
  });
  if (!doc) return { status: 404, error: "Note unavailable." };
  const current = doc.noteShare;
  if (command.method === "GET") {
    if (!current || !(Date.parse(current.expiresAt) > Date.now()))
      return { data: null };
    const token = tokenFor(doc._id, current);
    if (digest(token) !== current.tokenHash) return { data: null };
    return {
      data: {
        path: "/shared/notes/" + token,
        expiresAt: current.expiresAt,
        revision: current.revision,
      },
    };
  }
  if (recordVersion(doc) !== command.version)
    return { status: 409, error: "Note changed. Refresh before sharing." };
  const { expiresAt } = command;
  if (Date.parse(expiresAt) <= Date.now())
    return { status: 400, error: "Choose a future expiration." };
  const revision = randomUUID();
  const token = tokenFor(doc._id, { expiresAt, revision });
  if (
    current &&
    Date.parse(current.expiresAt) > Date.now() &&
    digest(tokenFor(doc._id, current)) === current.tokenHash
  )
    return {
      status: 409,
      error: "A link already exists. Reopen sharing to copy it.",
    };
  const result = await notes(db).updateOne(
    {
      ...conditionFilter(doc),
      "noteShare.revision": current?.revision ?? { $exists: false },
    },
    { $set: { noteShare: { revision, expiresAt, tokenHash: digest(token) } } },
  );
  if (!result.matchedCount)
    return { status: 409, error: "Note changed. Reopen sharing." };
  return {
    data: { path: "/shared/notes/" + token, expiresAt, revision },
    status: 201,
  };
}
