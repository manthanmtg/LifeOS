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

    // Authentication check
    const cookieStore = await cookies();
    const token = cookieStore.get("lifeos_token")?.value;
    const isAdmin = token ? !!(await verifyToken(token)) : false;

    if (
      !isAdmin &&
      module_type &&
      (module_type === LENDING_TYPE ||
        WARRANTY_DOMAIN_MANAGED_TYPES.has(module_type))
    ) {
      return ApiError("Unauthorized", 401);
    }

    const query: Record<string, unknown> = {};
    if (module_type === EXPENSE_SCHEDULE_TYPE)
      return ApiError("Use the Expenses schedules API", 400);
    if (module_type) query.module_type = module_type;
    else query.module_type = { $ne: EXPENSE_SCHEDULE_TYPE };

    if (isAdmin) {
      // Admin can see everything, or filter by public status
      if (requested_is_public !== null) {
        query.is_public = requested_is_public === "true";
      }
    } else {
      // General public can ONLY see public content
      query.is_public = true;
      if (!module_type)
        query.module_type = { $nin: [LENDING_TYPE, EXPENSE_SCHEDULE_TYPE] };
    }

    const db = await getDb();
    const contentColl = db.collection<ContentDocument>("content");
    const results = await contentColl
      .find(query)
      .sort({ created_at: -1 })
      .toArray();

    return ApiSuccess(results);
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

    const doc: Omit<ContentDocument, "_id"> = {
      module_type,
      is_public: is_public ?? false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      payload: parsed.data,
    };

    const db = await getDb();
    const contentColl = db.collection<ContentDocument>("content");
    const result = await contentColl.insertOne(doc as ContentDocument);

    return ApiSuccess(
      { ...doc, _id: result.insertedId, insertedId: result.insertedId },
      201,
    );
  } catch (error) {
    console.error("POST /api/content failed:", error);
    return ApiError("Failed to create content", 500);
  }
}
