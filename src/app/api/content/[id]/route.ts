import {
  insuranceRequestDay,
  policyWriteIssue,
} from "@/lib/insurance/write-validation";
import type { Policy } from "@/lib/insurance/model";
import { removePolicyFiles } from "@/lib/insurance/document-store";
import { contentAction } from "@/lib/metrics/content-action";
import { recordContentMutation } from "@/lib/metrics/server";
import {
  isPublicBlog,
  isBlogSlugConflict,
  normalizeBlogPublication,
} from "@/lib/blog-publication";
import { CropPeriodConflict, writeCropHistory } from "@/lib/crop-history-locks";
import { isFitnessContent } from "@/modules/fitness/model";
import {
  conditionFilter,
  recordVersion,
  stripUndefinedDeep,
} from "@/lib/cli/version";
import { LENDING_TYPE } from "@/modules/lending/model";
import { getDb } from "@/lib/mongodb";
import { EXPENSE_SCHEDULE_TYPE, SchemaRegistry } from "@/lib/schemas";
import { ContentDocument } from "@/lib/types";
import { ObjectId } from "mongodb";
import {
  ApiSuccess,
  ApiError,
  ApiValidationError,
  ApiNotFound,
} from "@/lib/api-response";
import { cookies } from "next/headers";
import { verifyToken } from "@/lib/auth";

const DOMAIN_MANAGED_TYPES = new Set([
  "expense_space",
  "expense_space_entry",
  "expense_space_document",
]);
const WARRANTY_DOMAIN_MANAGED_TYPES = new Set([
  "warranty_item",
  "warranty_document",
]);

const domainManagedError = () =>
  ApiError("Use the dedicated expense-spaces API for this content", 400);
const warrantyDomainManagedError = () =>
  ApiError("Use the dedicated warranty API for this content", 400);

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const id = (await params).id;
    if (!ObjectId.isValid(id)) {
      return ApiError("Invalid ID", 400);
    }
    const contentObjectId = new ObjectId(id);

    const db = await getDb();
    const contentColl = db.collection<ContentDocument>("content");
    const result = await contentColl.findOne(
      { _id: contentObjectId },
      { projection: { blobs: 0, revisions: 0, noteShare: 0 } },
    );

    if (
      !result ||
      result.module_type === "insurance_file" ||
      result.module_type === EXPENSE_SCHEDULE_TYPE
    )
      return ApiNotFound();

    // Security check for private documents
    if (
      !result.is_public ||
      result.module_type === "calendar_event" ||
      result.module_type === "reminder" ||
      result.module_type === "journal_entry" ||
      result.module_type === "place" ||
      result.module_type === "insurance_policy" ||
      result.module_type === "trip" ||
      result.module_type === "note" ||
      result.module_type === "crop_history" ||
      (result.module_type === "blog_post" && !isPublicBlog(result)) ||
      result.module_type === LENDING_TYPE ||
      isFitnessContent(result.module_type) ||
      WARRANTY_DOMAIN_MANAGED_TYPES.has(result.module_type)
    ) {
      const cookieStore = await cookies();
      const token = cookieStore.get("lifeos_token")?.value;
      const isAdmin = token ? !!(await verifyToken(token)) : false;

      if (!isAdmin) {
        return ApiError("Unauthorized", 401);
      }
    }

    return ApiSuccess(
      result.module_type === "journal_entry" ||
        result.module_type === "place" ||
        result.module_type === "insurance_policy" ||
        result.module_type === "trip" ||
        result.module_type === "note" ||
        isFitnessContent(result.module_type) ||
        result.module_type === "blog_post"
        ? { ...result, version: recordVersion(result) }
        : result,
    );
  } catch (error) {
    console.error("GET /api/content/[id] failed:", error);
    return ApiError("Failed to fetch content", 500);
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const id = (await params).id;
    if (!ObjectId.isValid(id)) {
      return ApiError("Invalid ID", 400);
    }
    const contentObjectId = new ObjectId(id);

    const body = await request.json().catch(() => ({}));
    const { is_public, payload } = body;

    if (is_public !== undefined && typeof is_public !== "boolean") {
      return ApiError("is_public must be a boolean", 400);
    }

    const db = await getDb();
    const contentColl = db.collection<ContentDocument>("content");

    const existing = await contentColl.findOne({ _id: contentObjectId });
    if (!existing || existing.module_type === "insurance_file")
      return ApiNotFound();
    if (existing.module_type === EXPENSE_SCHEDULE_TYPE) {
      return ApiError("Use the Expenses schedules API", 400);
    }
    if (existing.module_type === "note")
      return ApiError("Use the Notes API.", 400);
    if (existing.module_type === LENDING_TYPE) {
      return ApiError("Use the dedicated lending API for this content", 400);
    }
    if (DOMAIN_MANAGED_TYPES.has(existing.module_type)) {
      return domainManagedError();
    }
    if (WARRANTY_DOMAIN_MANAGED_TYPES.has(existing.module_type)) {
      return warrantyDomainManagedError();
    }

    const fitness = isFitnessContent(existing.module_type);
    const blog = existing.module_type === "blog_post";
    const versionedContent = blog || existing.module_type === "place";
    const suppliedVersion = request.headers.get("if-match");
    if (
      (versionedContent || existing.module_type === "crop_history") &&
      suppliedVersion &&
      suppliedVersion !== recordVersion(existing)
    ) {
      return ApiError("This record changed. Reload it and try again.", 409);
    }
    if (existing.module_type === "calendar_event" && is_public === true)
      return ApiError("Calendar events are private.", 400);
    if (existing.module_type === "place" && is_public === true)
      return ApiError("Places are private.", 400);
    if (existing.module_type === "reminder" && is_public === true)
      return ApiError("Reminders are private.", 400);
    const insurance = existing.module_type === "insurance_policy";
    const journal = existing.module_type === "journal_entry";
    const trip = existing.module_type === "trip";
    if (insurance && is_public === true)
      return ApiError("Insurance policies are private.", 400);
    if (journal && is_public === true)
      return ApiError("Journal entries are private.", 400);
    if (trip && is_public === true) return ApiError("Trips are private.", 400);
    if (fitness && is_public === true) {
      return ApiError("Fitness records are private.", 400);
    }
    if (
      (fitness || insurance || journal || trip) &&
      request.headers.get("if-match") !== recordVersion(existing)
    ) {
      return ApiError("This record changed. Reload it and try again.", 409);
    }

    const schema = SchemaRegistry[existing.module_type];
    if (payload !== undefined && !schema) {
      return ApiError("Unknown module_type for existing content", 400);
    }
    let input = payload;
    // Document metadata is owned by the versioned policy document actions.
    if (insurance && isRecord(payload) && isRecord(existing.payload)) {
      input = {
        ...payload,
        documents: existing.payload.documents ?? [],
        documentCategories: existing.payload.documentCategories ?? [],
      };
    }
    // Compact Health profiles include a photo descriptor. Restore only the
    // current record's bytes, and keep ordinary PUT removal/replacement intact.
    if (
      existing.module_type === "health_profile" &&
      body.keepProfilePhoto === true &&
      isRecord(payload) &&
      isRecord(existing.payload)
    ) {
      input = { ...payload, profile_pic: existing.payload.profile_pic };
    }
    if (existing.module_type === "expense" && isRecord(payload)) {
      const source = isRecord(existing.payload)
        ? existing.payload.recurring_source_id
        : undefined;
      if (
        payload.recurring_source_id !== undefined &&
        payload.recurring_source_id !== source
      ) {
        return ApiError(
          "Recurring provenance is managed by Expenses schedules",
          400,
        );
      }
      input = source
        ? { ...payload, recurring_source_id: source, is_recurring: true }
        : payload;
    }
    const parsedPayload =
      input !== undefined && schema ? schema.safeParse(input) : undefined;
    if (parsedPayload && !parsedPayload.success) {
      return ApiValidationError(parsedPayload.error.format());
    }

    if (insurance && parsedPayload?.success) {
      const issue = policyWriteIssue(
        parsedPayload.data as Policy,
        insuranceRequestDay(request),
        existing.payload as Policy,
      );
      if (issue) return ApiError(issue, 400);
    }
    const updateData: Partial<ContentDocument> = {
      updated_at: new Date().toISOString(),
    };
    if (is_public !== undefined) updateData.is_public = is_public;
    if (parsedPayload?.success) {
      updateData.payload = blog
        ? stripUndefinedDeep(
            normalizeBlogPublication(
              parsedPayload.data as Record<string, unknown>,
              existing.payload as Record<string, unknown>,
            ),
          )
        : fitness || insurance
          ? stripUndefinedDeep(parsedPayload.data)
          : parsedPayload.data;
    }
    if (fitness || insurance || journal || trip) updateData.is_public = false;

    const versioned =
      fitness ||
      insurance ||
      journal ||
      trip ||
      versionedContent ||
      existing.module_type === "crop_history";
    const updated = await writeCropHistory(
      db,
      existing.module_type,
      [existing.payload, updateData.payload],
      () =>
        contentColl.updateOne(
          versioned ? conditionFilter(existing) : { _id: contentObjectId },
          { $set: updateData },
        ),
    );
    if (versioned && !updated.matchedCount) {
      return ApiError("This record changed. Reload it and try again.", 409);
    }

    if (updated.matchedCount)
      recordContentMutation(
        existing.module_type,
        contentAction(
          existing.module_type,
          "update",
          updateData.payload,
          existing.payload,
        ),
      );
    return ApiSuccess({
      success: true,
      ...(versionedContent || insurance || journal || trip
        ? { version: recordVersion({ ...existing, ...updateData }) }
        : {}),
    });
  } catch (error) {
    if (isBlogSlugConflict(error))
      return ApiError(
        "A Blog post already uses this slug. Choose another slug.",
        409,
      );
    if (error instanceof CropPeriodConflict)
      return ApiError(error.message, 409);
    console.error("PUT /api/content/[id] failed:", error);
    return ApiError("Failed to update content", 500);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const id = (await params).id;
    if (!ObjectId.isValid(id)) {
      return ApiError("Invalid ID", 400);
    }
    const contentObjectId = new ObjectId(id);

    const body: unknown = await request.json().catch(() => ({}));
    if (!isRecord(body)) {
      return ApiError("Request body must be an object", 400);
    }

    const hasIsPublic = Object.prototype.hasOwnProperty.call(body, "is_public");
    const hasPayload = Object.prototype.hasOwnProperty.call(body, "payload");
    if (!hasIsPublic && !hasPayload) {
      return ApiError("Patch must include is_public or payload", 400);
    }
    if (hasIsPublic && typeof body.is_public !== "boolean") {
      return ApiError("is_public must be a boolean", 400);
    }
    if (hasPayload && !isRecord(body.payload)) {
      return ApiError("payload must be an object", 400);
    }

    const db = await getDb();
    const contentColl = db.collection<ContentDocument>("content");
    const existing = await contentColl.findOne({ _id: contentObjectId });
    if (!existing || existing.module_type === "insurance_file")
      return ApiNotFound();
    if (existing.module_type === EXPENSE_SCHEDULE_TYPE) {
      return ApiError("Use the Expenses schedules API", 400);
    }
    if (existing.module_type === "note")
      return ApiError("Use the Notes API.", 400);
    if (existing.module_type === LENDING_TYPE) {
      return ApiError("Use the dedicated lending API for this content", 400);
    }
    if (DOMAIN_MANAGED_TYPES.has(existing.module_type)) {
      return domainManagedError();
    }
    if (WARRANTY_DOMAIN_MANAGED_TYPES.has(existing.module_type)) {
      return warrantyDomainManagedError();
    }

    if (existing.module_type === "insurance_policy")
      return ApiError("Use a versioned PUT to update insurance policies.", 405);
    if (existing.module_type === "journal_entry")
      return ApiError("Use a versioned PUT to update Journal entries.", 400);
    if (existing.module_type === "trip")
      return ApiError("Use a versioned PUT to update trips.", 405);
    if (isFitnessContent(existing.module_type)) {
      return ApiError("Use a versioned PUT to update Fitness records.", 405);
    }

    const blog = existing.module_type === "blog_post";
    const versionedContent = blog || existing.module_type === "place";
    const suppliedVersion = request.headers.get("if-match");
    if (
      versionedContent &&
      suppliedVersion &&
      suppliedVersion !== recordVersion(existing)
    ) {
      return ApiError("This record changed. Reload it and try again.", 409);
    }

    const updateFields: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (existing.module_type === "calendar_event" && body.is_public === true)
      return ApiError("Calendar events are private.", 400);
    if (existing.module_type === "place" && body.is_public === true)
      return ApiError("Places are private.", 400);
    if (existing.module_type === "reminder" && body.is_public === true)
      return ApiError("Reminders are private.", 400);
    if (hasIsPublic) updateFields.is_public = body.is_public;

    let nextPayload: unknown;
    if (hasPayload) {
      const schema = SchemaRegistry[existing.module_type];
      if (!schema) {
        return ApiError("Unknown module_type for existing content", 400);
      }
      if (!isRecord(existing.payload)) {
        return ApiError("Existing content payload is invalid", 500);
      }

      const payloadPatch = body.payload as Record<string, unknown>;
      const invalidField = Object.keys(payloadPatch).find(
        (key) =>
          key.includes(".") ||
          key.startsWith("$") ||
          key === "__proto__" ||
          key === "constructor" ||
          key === "prototype",
      );
      if (invalidField) {
        return ApiError(`Invalid payload field: ${invalidField}`, 400);
      }

      if (
        existing.module_type === "expense" &&
        (Object.hasOwn(payloadPatch, "recurring_source_id") ||
          (existing.payload.recurring_source_id &&
            payloadPatch.is_recurring === false))
      ) {
        return ApiError(
          "Recurring provenance is managed by Expenses schedules",
          400,
        );
      }

      const parsedPayload = schema.safeParse({
        ...existing.payload,
        ...payloadPatch,
      });
      if (!parsedPayload.success) {
        return ApiValidationError(parsedPayload.error.format());
      }

      nextPayload = blog
        ? stripUndefinedDeep(
            normalizeBlogPublication(
              parsedPayload.data as Record<string, unknown>,
              existing.payload,
            ),
          )
        : parsedPayload.data;
      const validatedPayload = parsedPayload.data as Record<string, unknown>;
      const unknownField = Object.keys(payloadPatch).find(
        (key) => !Object.prototype.hasOwnProperty.call(validatedPayload, key),
      );
      if (unknownField) {
        return ApiError(`Unknown payload field: ${unknownField}`, 400);
      }

      if (versionedContent) {
        updateFields.payload = nextPayload;
      } else {
        for (const key of Object.keys(payloadPatch)) {
          updateFields[`payload.${key}`] = validatedPayload[key];
        }
      }
    }

    const reopenTodo =
      existing.module_type === "todo" &&
      updateFields["payload.completed"] === false;
    if (reopenTodo) delete updateFields["payload.completed_at"];
    const cropHistory = existing.module_type === "crop_history";
    const updated = await writeCropHistory(
      db,
      existing.module_type,
      [existing.payload, nextPayload],
      () =>
        contentColl.updateOne(
          cropHistory || versionedContent
            ? conditionFilter(existing)
            : { _id: contentObjectId },
          {
            $set: updateFields,
            ...(reopenTodo
              ? { $unset: { "payload.completed_at": "" as const } }
              : {}),
          },
        ),
    );
    if ((cropHistory || versionedContent) && !updated.matchedCount) {
      return ApiError("This record changed. Reload it and try again.", 409);
    }

    if (updated.matchedCount)
      recordContentMutation(
        existing.module_type,
        contentAction(
          existing.module_type,
          "update",
          nextPayload,
          existing.payload,
        ),
      );
    return ApiSuccess({
      success: true,
      ...(versionedContent
        ? { version: recordVersion({ ...existing, ...updateFields }) }
        : {}),
    });
  } catch (error) {
    if (isBlogSlugConflict(error))
      return ApiError(
        "A Blog post already uses this slug. Choose another slug.",
        409,
      );
    if (error instanceof CropPeriodConflict)
      return ApiError(error.message, 409);
    console.error("PATCH /api/content/[id] failed:", error);
    return ApiError("Failed to update content", 500);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const id = (await params).id;
    if (!ObjectId.isValid(id)) {
      return ApiError("Invalid ID", 400);
    }
    const contentObjectId = new ObjectId(id);

    const db = await getDb();
    const contentColl = db.collection<ContentDocument>("content");

    const existing = await contentColl.findOne({ _id: contentObjectId });
    if (!existing || existing.module_type === "insurance_file")
      return ApiNotFound();
    if (existing.module_type === EXPENSE_SCHEDULE_TYPE) {
      return ApiError("Use the Expenses schedules API", 400);
    }
    if (existing.module_type === "note")
      return ApiError("Use the Notes API.", 400);
    if (existing.module_type === LENDING_TYPE) {
      return ApiError("Use the dedicated lending API for this content", 400);
    }
    if (DOMAIN_MANAGED_TYPES.has(existing.module_type)) {
      return domainManagedError();
    }
    if (WARRANTY_DOMAIN_MANAGED_TYPES.has(existing.module_type)) {
      return warrantyDomainManagedError();
    }

    let filter: Record<string, unknown> = { _id: contentObjectId };
    const fitness = isFitnessContent(existing.module_type);
    const blog = existing.module_type === "blog_post";
    const versionedContent = blog || existing.module_type === "place";
    const insurance = existing.module_type === "insurance_policy";
    const journal = existing.module_type === "journal_entry";
    const trip = existing.module_type === "trip";
    if (versionedContent || insurance || journal || trip) {
      const suppliedVersion = request.headers.get("if-match");
      if (
        (insurance || journal || trip || suppliedVersion) &&
        suppliedVersion !== recordVersion(existing)
      ) {
        return ApiError("This record changed. Reload it and try again.", 409);
      }
      filter = conditionFilter(existing);
    }
    if (fitness) {
      const record = await contentColl.findOne({ _id: contentObjectId });
      if (!record) return ApiNotFound();
      if (request.headers.get("if-match") !== recordVersion(record)) {
        return ApiError("This record changed. Reload it and try again.", 409);
      }
      filter = conditionFilter(record);
    }

    const cropHistory = existing.module_type === "crop_history";
    if (cropHistory) filter.payload = existing.payload;
    const result = await writeCropHistory(
      db,
      existing.module_type,
      [existing.payload],
      () => contentColl.deleteOne(filter),
    );
    if (
      (fitness ||
        insurance ||
        journal ||
        trip ||
        cropHistory ||
        versionedContent) &&
      !result.deletedCount
    ) {
      return ApiError("This record changed. Reload it and try again.", 409);
    }
    if (result.deletedCount === 0) return ApiNotFound();

    if (insurance) await removePolicyFiles(db, existing.payload);
    recordContentMutation(existing.module_type, "delete");
    return ApiSuccess({ success: true });
  } catch (error) {
    if (isBlogSlugConflict(error))
      return ApiError(
        "A Blog post already uses this slug. Choose another slug.",
        409,
      );
    if (error instanceof CropPeriodConflict)
      return ApiError(error.message, 409);
    console.error("DELETE /api/content/[id] failed:", error);
    return ApiError("Failed to delete content", 500);
  }
}
