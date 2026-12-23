import { validateInsuranceBackup } from "@/lib/insurance/backup";
import {
  NoteSchema,
  noteKey,
  RevisionSchema,
  HISTORY_LIMIT,
  MAX_FILES_BYTES,
  FileId,
} from "@/modules/notes/model";
import { z } from "zod";
import {
  EmiLoanSchema,
  IdeaSchema,
  VehicleSchema,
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
import { ApiError } from "@/lib/api-response";
const MAX_IMPORT_DOCS = 50000;
const BackupTimestampSchema = z.iso.datetime();

// Earlier LifeOS versions accepted these values. Preserve them on restore
// without guessing a fee unit, inventing a year, or truncating the description.
// Keep normal writes and every other field on the current module schemas.
const legacySchemas = new Map<string, z.ZodType>([
  [
    "emi_loan",
    EmiLoanSchema.extend({
      processing_fee_percent: z.number().nonnegative().optional(),
    }),
  ],
  [
    "idea",
    IdeaSchema.extend({ description: z.string().trim().min(1).optional() }),
  ],
  [
    "vehicle",
    VehicleSchema.extend({
      year: z
        .int()
        .positive()
        .max(new Date().getFullYear() + 1)
        .optional(),
    }),
  ],
]);

function normalizeWarrantyDocument(payload: unknown) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload))
    return payload;
  // Older document uploads persisted missing optional fields as BSON null.
  const normalized: Record<string, unknown> = { ...payload };
  for (const field of ["coverage_id", "service_id", "notes"]) {
    if (normalized[field] === null) delete normalized[field];
  }
  return normalized;
}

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

// Run the same non-mutating checks before sending an archive and before restore.
export function prepareRestore(input: unknown) {
  const body = input as {
    version?: unknown;
    data?: Record<string, unknown>;
  } | null;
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

  if (Array.isArray(body.data.system)) {
    const ids = body.data.system.map((doc) => doc._id ?? "global");
    if (
      ids.some((id) => typeof id !== "string" || !id) ||
      new Set(ids).size !== ids.length
    )
      return ApiError("Invalid or duplicate system ID", 400);
  }
  const content: Record<string, unknown>[] | undefined = body.data.content as
    | Record<string, unknown>[]
    | undefined;
  let contentDocs = content?.map(stripMongoId);
  if (content?.some((document) => document.module_type === LENDING_TYPE)) {
    const borrowerIds = new Map<string, ObjectId>();
    contentDocs = content.map((document) => {
      const restored = stripMongoId(document);
      const oldId = BorrowerIdSchema.safeParse(document._id);
      if (document.module_type !== "person" || !oldId.success) return restored;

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
    if (!Object.hasOwn(SchemaRegistry, moduleType)) continue;
    const schema = legacySchemas.get(moduleType) ?? SchemaRegistry[moduleType];
    if (moduleType === "warranty_document")
      document.payload = normalizeWarrantyDocument(document.payload);
    const parsed = schema.safeParse(document.payload);
    if (!parsed.success) {
      // Only expose field names defined by the schema, never user-supplied
      // object keys, Zod messages, or rejected values.
      const key = parsed.error.issues[0]?.path[0];
      const field =
        typeof key === "string" &&
        schema instanceof z.ZodObject &&
        Object.hasOwn(schema.shape, key)
          ? key
          : undefined;
      return ApiError(
        `Backup contains an invalid ${moduleType} payload (document ${index}).`,
        400,
        field ? { field } : undefined,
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

  return {
    contentDocs,
    system: body.data.system as Record<string, unknown>[] | undefined,
    metrics: (body.data.metrics as Record<string, unknown>[] | undefined)?.map(
      stripMongoId,
    ),
  };
}
