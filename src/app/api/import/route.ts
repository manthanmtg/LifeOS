import { validateInsuranceBackup } from "@/lib/insurance/backup";
import {
  NoteSchema,
  noteKey,
  RevisionSchema,
  HISTORY_LIMIT,
  MAX_FILES_BYTES,
  FileId,
} from "@/modules/notes/model";
import {
  stripSharing,
  withRestoreGuard,
  ShareError,
} from "@/lib/crop-history-sharing/state";
import { z } from "zod";
import {
  EXPENSE_SCHEDULE_TYPE,
  ExpensePostingBatchSchema,
  ExpenseScheduleSchema,
  SchemaRegistry,
} from "@/lib/schemas";
import { ObjectId } from "mongodb";
import {
  BorrowerIdSchema,
  LENDING_TYPE,
  LendingLoanSchema,
} from "@/modules/lending/model";
import { NextRequest } from "next/server";
import { getDb } from "@/lib/mongodb";
import { ApiSuccess, ApiError } from "@/lib/api-response";

const MAX_IMPORT_DOCS = 50000;
const BackupTimestampSchema = z.iso.datetime();

function isPlainObjectArray(arr: unknown): arr is Record<string, unknown>[] {
  return (
    Array.isArray(arr) &&
    arr.every(
      (item) =>
        typeof item === "object" && item !== null && !Array.isArray(item),
    )
  );
}

function stripMongoId(document: Record<string, unknown>) {
  const withoutId = { ...document };
  delete withoutId._id;
  return withoutId;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    if (
      !body ||
      typeof body !== "object" ||
      !body.data ||
      typeof body.data !== "object"
    ) {
      return ApiError("Invalid backup format", 400);
    }

    // Validate version field
    if (body.version && body.version !== "1.0") {
      return ApiError("Unsupported backup version", 400);
    }

    // Validate each collection is an array of plain objects with size limits
    for (const key of ["system", "content", "metrics"]) {
      if (body.data[key] !== undefined) {
        if (!isPlainObjectArray(body.data[key])) {
          return ApiError(
            `Invalid format: data.${key} must be an array of objects`,
            400,
          );
        }
        if (body.data[key].length > MAX_IMPORT_DOCS) {
          return ApiError(
            `Too many documents in data.${key} (max ${MAX_IMPORT_DOCS})`,
            400,
          );
        }
      }
    }

    const content: Record<string, unknown>[] | undefined = body.data.content;
    let contentDocs = content?.map(stripMongoId);
    if (content?.some((document) => document.module_type === LENDING_TYPE)) {
      const borrowerIds = new Map<string, ObjectId>();
      contentDocs = content.map((document) => {
        const restored = stripMongoId(document);
        const oldId = BorrowerIdSchema.safeParse(document._id);
        if (document.module_type !== "person" || !oldId.success)
          return restored;

        const _id = new ObjectId();
        borrowerIds.set(oldId.data, _id);
        return { ...restored, _id };
      });

      for (const document of contentDocs) {
        if (document.module_type !== LENDING_TYPE) continue;
        const loan = LendingLoanSchema.safeParse(document.payload);
        if (!loan.success)
          return ApiError("Backup contains an invalid lending record.", 400);
        const borrower = borrowerIds.get(loan.data.borrower_id);
        document.payload = {
          ...loan.data,
          borrower_id: borrower?.toHexString() ?? loan.data.borrower_id,
        };
        document.is_public = false;
      }
    }

    for (const [index, source] of (content ?? []).entries()) {
      if (source.module_type !== EXPENSE_SCHEDULE_TYPE) continue;
      const parsed = ExpenseScheduleSchema.safeParse(source.payload);
      if (
        !parsed.success ||
        typeof source._id !== "string" ||
        !ObjectId.isValid(source._id) ||
        !BackupTimestampSchema.safeParse(source.created_at).success ||
        !BackupTimestampSchema.safeParse(source.updated_at).success ||
        (source.pending_post !== undefined &&
          (!parsed.data.active ||
            !ExpensePostingBatchSchema.safeParse(source.pending_post).success))
      ) {
        return ApiError("Backup contains an invalid expense schedule.", 400);
      }
      Object.assign(contentDocs![index], {
        _id: new ObjectId(source._id),
        payload: parsed.data,
        is_public: false,
      });
    }

    for (const [index, source] of (content ?? []).entries()) {
      if (
        source.module_type !== "expense" ||
        typeof source._id !== "string" ||
        !ObjectId.isValid(source._id)
      )
        continue;
      const payload = source.payload as {
        recurring_source_id?: unknown;
      } | null;
      if (typeof payload?.recurring_source_id === "string") {
        contentDocs![index]._id = new ObjectId(source._id);
      }
    }

    const restoredIds = new Set<string>();
    for (const document of contentDocs ?? []) {
      if (!(document._id instanceof ObjectId)) continue;
      const id = document._id.toHexString();
      if (restoredIds.has(id))
        return ApiError("Backup contains duplicate content IDs.", 400);
      restoredIds.add(id);
    }

    const noteNames = new Set<string>();
    for (const document of contentDocs ?? []) {
      if (document.module_type !== "note") continue;
      const parsed = z
        .object({
          payload: NoteSchema,
          revisions: z.array(RevisionSchema).max(HISTORY_LIMIT).optional(),
          blobs: z.record(FileId, z.base64()).default({}),
        })
        .safeParse(document);
      if (!parsed.success)
        return ApiError("Backup contains an invalid note.", 400);
      const { payload, blobs } = parsed.data;
      if (
        Object.keys(blobs).length !== payload.files.length ||
        new Set(payload.files.map((f) => f.id)).size !== payload.files.length ||
        payload.files.reduce((n, f) => n + f.size, 0) > MAX_FILES_BYTES ||
        payload.files.some(
          (f) =>
            !blobs[f.id] || Buffer.byteLength(blobs[f.id], "base64") !== f.size,
        )
      )
        return ApiError("Backup contains invalid note attachments.", 400);
      const key = noteKey(payload.name);
      if (noteNames.has(key))
        return ApiError("Backup contains duplicate note names.", 409);
      noteNames.add(key);
      delete document.noteShare;
      Object.assign(document, { payload, noteKey: key, is_public: false });
    }

    const blogSlugs = new Set<string>();
    for (const document of contentDocs ?? []) {
      if (
        document.module_type !== "blog_post" ||
        !document.payload ||
        typeof document.payload !== "object"
      )
        continue;
      const slug = (document.payload as Record<string, unknown>).slug;
      if (typeof slug !== "string") continue;
      if (blogSlugs.has(slug))
        return ApiError(
          "Backup contains duplicate Blog slugs. Resolve them before restoring.",
          409,
        );
      blogSlugs.add(slug);
    }

    // Revalidate payloads for registered module types so a backup cannot
    // repopulate the database with invalid or stale document shapes.
    // Unregistered module types are tolerated for backward compatibility.
    for (const [index, document] of (contentDocs ?? []).entries()) {
      const moduleType = document.module_type;
      if (typeof moduleType !== "string") continue;
      const schema = SchemaRegistry[moduleType];
      if (!schema) continue;
      const parsed = schema.safeParse(document.payload);
      if (!parsed.success) {
        return ApiError(
          `Backup contains an invalid ${moduleType} payload (document ${index}).`,
          400,
        );
      }
      if (
        moduleType === "journal_entry" ||
        moduleType === "place" ||
        moduleType === "insurance_policy" ||
        moduleType === "insurance_file" ||
        moduleType === "trip" ||
        moduleType === "reminder" ||
        moduleType === "calendar_event"
      ) {
        document.payload = parsed.data;
        document.is_public = false;
      }
    }

    if (contentDocs && !validateInsuranceBackup(contentDocs))
      return ApiError(
        "Insurance documents are missing, duplicated or damaged.",
        400,
      );
    const db = await getDb();
    const results: Record<string, number> = {};

    if (body.data.system || contentDocs)
      await withRestoreGuard(db, async () => {
        // Restore system collection
        if (body.data.system && Array.isArray(body.data.system)) {
          await db.collection("system").deleteMany({});
          if (body.data.system.length > 0) {
            // Strip MongoDB _id to avoid conflicts
            const docs = body.data.system.map((d: Record<string, unknown>) => {
              const { _id, ...rest } = stripSharing(d);
              return { _id: _id || "global", ...rest };
            });
            await db.collection("system").insertMany(docs);
          }
          results.system = body.data.system.length;
        }

        // Restore content collection
        if (contentDocs) {
          await db.collection("content").deleteMany({});
          if (contentDocs.length > 0) {
            await db.collection("content").insertMany(contentDocs);
          }
          results.content = contentDocs.length;
        }
      });
    // Restore metrics collection
    if (body.data.metrics && Array.isArray(body.data.metrics)) {
      await db.collection("metrics").deleteMany({});
      if (body.data.metrics.length > 0) {
        const docs = body.data.metrics.map((d: Record<string, unknown>) =>
          stripMongoId(d),
        );
        await db.collection("metrics").insertMany(docs);
      }
      results.metrics = body.data.metrics.length;
    }

    return ApiSuccess({ success: true, restored: results });
  } catch (e: unknown) {
    if (e instanceof ShareError) return ApiError(e.message, e.status);
    console.error("POST /api/import failed");
    return ApiError("Import failed", 500);
  }
}
