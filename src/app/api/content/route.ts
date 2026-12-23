import {
  insuranceRequestDay,
  policyWriteIssue,
} from "@/lib/insurance/write-validation";
import type { Policy } from "@/lib/insurance/model";
import { contentAction } from "@/lib/metrics/content-action";
import { recordContentMutation } from "@/lib/metrics/server";
import { compact, notes, present } from "@/modules/notes/store";
import {
  boardProjection,
  compactBoard,
  type Board,
} from "@/modules/whiteboard/library";
import {
  PUBLIC_BLOG_STATUS,
  isBlogSlugConflict,
  normalizeBlogPublication,
} from "@/lib/blog-publication";
import { CropPeriodConflict, writeCropHistory } from "@/lib/crop-history-locks";
import {
  FITNESS_BCA,
  FITNESS_CONTENT_TYPES,
  isFitnessContent,
} from "@/modules/fitness/model";
import { recordVersion, stripUndefinedDeep } from "@/lib/cli/version";
import { LENDING_TYPE } from "@/modules/lending/model";
import { getDb } from "@/lib/mongodb";
import { EXPENSE_SCHEDULE_TYPE, SchemaRegistry } from "@/lib/schemas";
import { ContentDocument } from "@/lib/types";
import { ApiSuccess, ApiError, ApiValidationError } from "@/lib/api-response";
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

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const module_type = searchParams.get("module_type");
    const requested_is_public = searchParams.get("is_public");

    if (module_type === "insurance_file")
      return ApiError("Use the policy documents API.", 404);
    const compactHealth =
      module_type === "health_profile" &&
      searchParams.get("view") === "compact";

    // Authentication check
    const cookieStore = await cookies();
    const token = cookieStore.get("lifeos_token")?.value;
    const isAdmin = token ? !!(await verifyToken(token)) : false;

    if (
      !isAdmin &&
      module_type &&
      (compactHealth ||
        module_type === "calendar_event" ||
        module_type === "journal_entry" ||
        module_type === "place" ||
        module_type === "insurance_policy" ||
        module_type === "trip" ||
        module_type === "reminder" ||
        module_type === "note" ||
        module_type === "crop_history" ||
        module_type === LENDING_TYPE ||
        isFitnessContent(module_type) ||
        WARRANTY_DOMAIN_MANAGED_TYPES.has(module_type))
    ) {
      return ApiError("Unauthorized", 401);
    }

    const query: Record<string, unknown> = {};
    if (module_type === EXPENSE_SCHEDULE_TYPE)
      return ApiError("Use the Expenses schedules API", 400);
    if (module_type) query.module_type = module_type;
    else
      query.module_type = { $nin: [EXPENSE_SCHEDULE_TYPE, "insurance_file"] };

    if (isAdmin) {
      // Admin can see everything, or filter by public status
      if (requested_is_public !== null) {
        query.is_public = requested_is_public === "true";
      }
    } else {
      // General public can ONLY see public content
      query.is_public = true;
      query.$or = [
        { module_type: { $ne: "blog_post" } },
        { "payload.status": PUBLIC_BLOG_STATUS },
      ];
      if (!module_type)
        query.module_type = {
          $nin: [
            "calendar_event",
            "journal_entry",
            "place",
            "insurance_policy",
            "insurance_file",
            "trip",
            "reminder",
            "note",
            "crop_history",
            LENDING_TYPE,
            EXPENSE_SCHEDULE_TYPE,
            ...FITNESS_CONTENT_TYPES,
          ],
        };
    }

    const db = await getDb();
    const contentColl = db.collection<ContentDocument>("content");
    if (
      isAdmin &&
      searchParams.get("view") === "calendar" &&
      (module_type === "todo" || module_type === "reminder")
    ) {
      const task = module_type === "todo";
      const due = task ? "payload.due_date" : "payload.due_at";
      const rows = await contentColl
        .find(
          {
            ...query,
            [due]: { $type: "string" },
            ...(task
              ? { "payload.completed": { $ne: true } }
              : { "payload.completed_at": null }),
          },
          { projection: { "payload.title": 1, [due]: 1 } },
        )
        .toArray();
      return ApiSuccess(rows);
    }
    // Keep photo bytes out of the timeline. Opening an entry fetches its
    // current photo and version together through the single-record route.
    if (
      module_type === "journal_entry" &&
      searchParams.get("view") === "timeline"
    ) {
      const rows = await contentColl
        .find(query, {
          projection: {
            created_at: 1,
            "payload.title": 1,
            "payload.date": 1,
            "payload.body": 1,
            "payload.kind": 1,
            "payload.mood": 1,
            "payload.place": 1,
            "payload.tags": 1,
            "payload.starred": 1,
            hasPhoto: { $eq: [{ $type: "$payload.photo" }, "string"] },
          },
        })
        .sort({ "payload.date": -1, created_at: -1 })
        .toArray();
      return ApiSuccess(rows);
    }
    if (module_type === "note") {
      const rows = await notes(db)
        .find(query, {
          projection: {
            blobs: 0,
            revisions: 0,
            "noteShare.revision": 0,
            "noteShare.tokenHash": 0,
          },
        })
        .sort({ "payload.pinned": -1, updated_at: -1 })
        .toArray();
      return ApiSuccess(
        rows.map((row) => ({
          ...present(row),
          _id: row._id,
          module_type,
          sharedUntil:
            row.noteShare && Date.parse(row.noteShare.expiresAt) > Date.now()
              ? row.noteShare.expiresAt
              : undefined,
        })),
      );
    }
    if (
      module_type === "whiteboard_note" &&
      searchParams.get("view") === "library"
    ) {
      const rows = await contentColl
        .find<Board>(query, { projection: boardProjection })
        .sort({ updated_at: -1 })
        .toArray();
      return ApiSuccess(rows.map(compactBoard));
    }
    if (compactHealth) {
      // Keep the MIME type to distinguish existing photos from absent ones.
      const profiles = await contentColl
        .find(query, { projection: { "payload.profile_pic.data": 0 } })
        .sort({ created_at: -1 })
        .toArray();
      return ApiSuccess(profiles);
    }
    // The gallery opens individual decks by id. Keep multi-megabyte inline
    // uploads out of its initial response and leave standard GETs unchanged.
    const gallery =
      module_type === "deck" && searchParams.get("view") === "library";
    const cursor = gallery
      ? contentColl.find(query, { projection: { "payload.deck_url": 0 } })
      : module_type === FITNESS_BCA
        ? contentColl.find(query, {
            projection: { "payload.attachment.data": 0 },
          })
        : !module_type && isAdmin
          ? contentColl.find(query, { projection: compact })
          : contentColl.find(query);
    const results = await cursor.sort({ created_at: -1 }).toArray();

    return ApiSuccess(
      isAdmin
        ? results.map((record) =>
            record.module_type === "crop_history" ||
            record.module_type === "place" ||
            record.module_type === "blog_post" ||
            record.module_type === "insurance_policy" ||
            record.module_type === "trip"
              ? { ...record, version: recordVersion(record) }
              : record,
          )
        : results,
    );
  } catch (error) {
    console.error("GET /api/content failed:", error);
    return ApiError("Failed to fetch content", 500);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const { module_type, is_public, payload } = body;

    if (is_public !== undefined && typeof is_public !== "boolean") {
      return ApiError("is_public must be a boolean", 400);
    }

    if (!module_type || typeof module_type !== "string" || module_type === "") {
      return ApiError("module_type is required", 400);
    }

    if (module_type === "calendar_event" && is_public === true)
      return ApiError("Calendar events are private.", 400);

    if (module_type === "place" && is_public === true)
      return ApiError("Places are private.", 400);
    if (
      module_type === "insurance_file" ||
      (module_type === "insurance_policy" &&
        (payload?.documents?.length || payload?.documentCategories?.length))
    )
      return ApiError("Use the policy documents API.", 400);
    if (module_type === "insurance_policy" && is_public === true)
      return ApiError("Insurance policies are private.", 400);
    if (module_type === "trip" && is_public === true)
      return ApiError("Trips are private.", 400);
    if (module_type === "journal_entry" && is_public === true)
      return ApiError("Journal entries are private.", 400);

    if (module_type === "reminder" && is_public === true)
      return ApiError("Reminders are private.", 400);

    if (isFitnessContent(module_type) && is_public === true) {
      return ApiError("Fitness records are private.", 400);
    }

    if (module_type === "note") return ApiError("Use the Notes API.", 400);
    if (module_type === LENDING_TYPE) {
      return ApiError(
        "Use the dedicated lending API for this module_type",
        400,
      );
    }
    if (DOMAIN_MANAGED_TYPES.has(module_type)) {
      return ApiError(
        "Use the dedicated expense-spaces API for this module_type",
        400,
      );
    }
    if (WARRANTY_DOMAIN_MANAGED_TYPES.has(module_type)) {
      return ApiError(
        "Use the dedicated warranty API for this module_type",
        400,
      );
    }

    // Reject unknown module types to prevent unvalidated data insertion
    const schema = SchemaRegistry[module_type];
    if (!schema) {
      return ApiError("Unknown module_type", 400);
    }

    if (
      module_type === "expense" &&
      payload?.recurring_source_id !== undefined
    ) {
      return ApiError(
        "Recurring provenance is managed by Expenses schedules",
        400,
      );
    }

    // Validate using Zod schema
    const parsed = schema.safeParse(payload);
    if (!parsed.success) {
      return ApiValidationError(parsed.error.format());
    }

    if (module_type === "insurance_policy") {
      const issue = policyWriteIssue(
        parsed.data as Policy,
        insuranceRequestDay(request),
      );
      if (issue) return ApiError(issue, 400);
    }
    const doc: Omit<ContentDocument, "_id"> = {
      module_type,
      is_public: is_public ?? false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      payload:
        module_type === "blog_post"
          ? normalizeBlogPublication(parsed.data as Record<string, unknown>)
          : parsed.data,
    };

    const db = await getDb();
    const contentColl = db.collection<ContentDocument>("content");
    if (isFitnessContent(module_type) || module_type === "blog_post")
      doc.payload = stripUndefinedDeep(doc.payload);

    const result = await writeCropHistory(db, module_type, [doc.payload], () =>
      contentColl.insertOne(doc as ContentDocument),
    );

    recordContentMutation(
      module_type,
      contentAction(module_type, "create", doc.payload),
    );
    return ApiSuccess(
      {
        ...doc,
        _id: result.insertedId,
        insertedId: result.insertedId,
        ...(module_type === "place" ||
        module_type === "blog_post" ||
        module_type === "insurance_policy" ||
        module_type === "trip"
          ? { version: recordVersion(doc) }
          : {}),
      },
      201,
    );
  } catch (error) {
    if (isBlogSlugConflict(error))
      return ApiError(
        "A Blog post already uses this slug. Choose another slug.",
        409,
      );
    if (error instanceof CropPeriodConflict)
      return ApiError(error.message, 409);
    console.error("POST /api/content failed:", error);
    return ApiError("Failed to create content", 500);
  }
}
