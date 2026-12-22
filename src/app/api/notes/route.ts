import { recordMutation } from "@/lib/metrics/server";
import { ZodError } from "zod";
import { ApiError, ApiSuccess } from "@/lib/api-response";
import { CliApiError } from "@/lib/cli/errors";
import { getDb } from "@/lib/mongodb";
import { FileId, MAX_FILES_BYTES } from "@/modules/notes/model";
import {
  Change,
  activeNotes,
  changeNote,
  createNote,
  loadNote,
  notes,
} from "@/modules/notes/store";

function failure(error: unknown) {
  if (error instanceof ZodError) return ApiError(error.issues[0].message, 400);
  if (error instanceof CliApiError)
    return ApiError(error.message, error.failure.status);
  return ApiError("Could not complete the note request.", 500);
}

export async function GET(request: Request) {
  try {
    const db = await getDb();
    const params = new URL(request.url).searchParams;
    const id = params.get("id");
    if (!id) {
      const rows = await notes(db)
        .find(activeNotes, { projection: { "payload.name": 1 } })
        .sort({ "payload.pinned": -1, updated_at: -1 })
        .toArray();
      return ApiSuccess(
        rows.map((row) => ({ id: String(row._id), name: row.payload.name })),
      );
    }
    if (params.has("file")) {
      const key = FileId.parse(params.get("file"));
      const doc = await loadNote(db, id, {
        ["blobs." + key]: 1,
        "payload.files": 1,
      });
      const file = doc.payload.files.find((f) => f.id === key);
      const data = doc.blobs?.[key];
      if (!file || !data) return ApiError("File not found.", 404);
      return new Response(new Uint8Array(Buffer.from(data, "base64")), {
        headers: {
          "Content-Type": "application/octet-stream",
          "Content-Disposition":
            "attachment; filename*=UTF-8''" +
            encodeURIComponent(file.name).replaceAll("'", "%27"),
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "private, no-store",
        },
      });
    }
    const doc = await loadNote(db, id, { revisions: 1 });
    return ApiSuccess((doc.revisions ?? []).reverse());
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  try {
    const db = await getDb();
    const id = new URL(request.url).searchParams.get("id");
    const version = request.headers.get("if-match");
    if (
      request.headers.get("content-type")?.startsWith("multipart/form-data")
    ) {
      if (
        Number(request.headers.get("content-length")) >
        MAX_FILES_BYTES + 4096
      )
        return ApiError("Attachments are limited to 8 MiB per note.", 413);
      const file = (await request.formData()).get("file");
      if (!(file instanceof File)) return ApiError("Choose a file.", 400);
      const updated = await changeNote(db, id, version, {
        action: "attach",
        file,
      });
      recordMutation("notes", "attach");
      return ApiSuccess(updated);
    }
    const body = await request.json().catch(() => null);
    if (!id) {
      const created = await createNote(db, body);
      recordMutation("notes", "create");
      return ApiSuccess(created, 201);
    }
    const change = Change.parse(body);
    const updated = await changeNote(db, id, version, change);
    recordMutation("notes", change.action);
    return ApiSuccess(updated);
  } catch (error) {
    return failure(error);
  }
}
