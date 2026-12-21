import { ObjectId, type Db } from "mongodb";
import { z } from "zod";
import { CliErrors } from "@/lib/cli/errors";
import {
  conditionFilter,
  contentIdValid,
  projectRecord,
  recordVersion,
  versionFormatValid,
} from "@/lib/cli/version";
import {
  FileId,
  HISTORY_LIMIT,
  MAX_FILES_BYTES,
  NoteAppend,
  NoteInput,
  NoteSchema,
  NoteUpdate,
  noteKey,
  type Note,
  type Revision,
} from "./model";

export interface NoteDocument {
  _id: ObjectId;
  module_type: "note";
  is_public: boolean;
  created_at: string;
  updated_at: string;
  payload: Note;
  noteKey: string;
  noteShare?: { revision: string; expiresAt: string; tokenHash: string } | null;
  revisions?: Revision[];
  blobs?: Record<string, string>;
}
export const notes = (db: Db) => db.collection<NoteDocument>("content");
export const compact = { blobs: 0, revisions: 0, noteShare: 0 };
export const activeNotes = {
  module_type: "note",
  "payload.trashed": false,
} as const;

export function present(note: NoteDocument) {
  return { ...projectRecord(note), payload: note.payload };
}

function conflict() {
  return CliErrors.conflict(
    "This note changed. Copy your draft and reload before editing again.",
  );
}

async function namedWrite<T>(db: Db, write: () => Promise<T>) {
  // The index also protects simultaneous creates and renames. Trash reserves names for restore.
  await notes(db).createIndex(
    { noteKey: 1 },
    { unique: true, partialFilterExpression: { module_type: "note" } },
  );
  try {
    return await write();
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === 11000
    )
      throw CliErrors.conflict(
        "Name already in use. Check Trash or choose another name.",
      );
    throw error;
  }
}

export async function createNote(db: Db, input: unknown) {
  const payload = NoteSchema.parse(NoteInput.parse(input));
  const now = new Date().toISOString();
  const doc: NoteDocument = {
    _id: new ObjectId(),
    module_type: "note",
    is_public: false,
    payload,
    noteKey: noteKey(payload.name),
    created_at: now,
    updated_at: now,
  };
  await namedWrite(db, () => notes(db).insertOne(doc));
  return present(doc);
}

export async function loadNote(
  db: Db,
  id: unknown,
  projection: Record<string, number> = compact,
) {
  if (!contentIdValid(id))
    throw CliErrors.invalidInput("A valid note ID is required.");
  const doc = await notes(db).findOne(
    { _id: new ObjectId(id), module_type: "note" },
    { projection },
  );
  if (!doc) throw CliErrors.recordNotFound("notes");
  return doc;
}

export const Change = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("update"), input: NoteUpdate }),
  z.strictObject({ action: z.literal("append"), input: NoteAppend }),
  z.strictObject({ action: z.literal("trash") }),
  z.strictObject({ action: z.literal("restore") }),
  z.strictObject({ action: z.literal("remove"), file: FileId }),
]);
type Operation = z.infer<typeof Change> | { action: "attach"; file: File };

export async function changeNote(
  db: Db,
  id: unknown,
  version: unknown,
  change: Operation,
) {
  if (!versionFormatValid(version))
    throw CliErrors.invalidInput("A note version is required.");
  const doc = await loadNote(db, id);
  if (recordVersion(doc) !== version) throw conflict();
  const old = doc.payload;
  if (old.trashed !== (change.action === "restore"))
    throw CliErrors.conflict(
      "Only trashed notes can be restored. Restore before editing.",
    );
  const next = { ...old };
  const fields: Record<string, unknown> = {};
  let remove: string | undefined;
  switch (change.action) {
    case "update":
      Object.assign(next, change.input);
      break;
    case "append":
      next.body = old.body
        ? old.body + "\n\n" + change.input.text
        : change.input.text;
      break;
    case "trash":
    case "restore":
      next.trashed = change.action === "trash";
      fields.noteShare = null;
      break;
    case "attach": {
      const file = change.file;
      if (
        !file.size ||
        old.files.reduce((n, f) => n + f.size, file.size) > MAX_FILES_BYTES
      )
        throw CliErrors.invalidInput(
          "Choose a non-empty file. Attachments are limited to 8 MiB per note.",
        );
      const key = crypto.randomUUID();
      next.files = [
        ...old.files,
        { id: key, name: file.name, size: file.size },
      ];
      fields["blobs." + key] = Buffer.from(await file.arrayBuffer()).toString(
        "base64",
      );
      break;
    }
    case "remove":
      next.files = old.files.filter((f) => f.id !== change.file);
      if (next.files.length === old.files.length)
        throw CliErrors.recordNotFound("notes", "File not found.");
      remove = "blobs." + change.file;
  }
  const payload = NoteSchema.parse(next);
  const snapshot =
    payload.name !== old.name ||
    payload.body !== old.body ||
    JSON.stringify(payload.tags) !== JSON.stringify(old.tags);
  const revision = {
    date: doc.updated_at,
    name: old.name,
    body: old.body,
    tags: old.tags,
  };
  const write = () =>
    notes(db).findOneAndUpdate(
      conditionFilter(doc),
      {
        $set: {
          ...fields,
          noteKey: noteKey(payload.name),
          payload,
          updated_at: new Date().toISOString(),
        },
        ...(remove ? { $unset: { [remove]: "" as const } } : {}),
        ...(snapshot
          ? {
              $push: {
                revisions: { $each: [revision], $slice: -HISTORY_LIMIT },
              },
            }
          : {}),
      },
      { returnDocument: "after", projection: compact },
    );
  const saved =
    payload.name === old.name ? await write() : await namedWrite(db, write);
  if (!saved) throw conflict();
  return present(saved);
}
