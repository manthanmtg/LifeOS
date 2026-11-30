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

    const db = await getDb();
    const results: Record<string, number> = {};

    // Restore system collection
    if (body.data.system && Array.isArray(body.data.system)) {
      await db.collection("system").deleteMany({});
      if (body.data.system.length > 0) {
        // Strip MongoDB _id to avoid conflicts
        const docs = body.data.system.map((d: Record<string, unknown>) => {
          const { _id, ...rest } = d;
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
    console.error("POST /api/import failed:", e);
    return ApiError("Import failed", 500);
  }
}
