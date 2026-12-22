import { withModuleAnalytics } from "@/lib/metrics/server";
import { getDb } from "@/lib/mongodb";
import { BillFolderSchema } from "@/lib/schemas";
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

async function requireAdmin() {
  const cookieStore = await cookies();
  const token = cookieStore.get("lifeos_token")?.value;
  return token ? !!(await verifyToken(token)) : false;
}

async function handlePut(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    if (!(await requireAdmin())) return ApiError("Unauthorized", 401);

    const { id } = await params;
    if (!ObjectId.isValid(id)) return ApiError("Invalid ID", 400);

    const body = await request.json().catch(() => ({}));
    const { payload } = body;

    const parsed = BillFolderSchema.safeParse(payload);
    if (!parsed.success) {
      return ApiValidationError(parsed.error.format());
    }

    const db = await getDb();
    const contentColl = db.collection<ContentDocument>("content");

    const existing = await contentColl.findOne({
      _id: new ObjectId(id),
      module_type: "bill_folder",
    });
    if (!existing) return ApiNotFound();

    await contentColl.updateOne(
      { _id: new ObjectId(id) },
      { $set: { payload: parsed.data, updated_at: new Date().toISOString() } },
    );

    return ApiSuccess({ success: true });
  } catch (error) {
    console.error("PUT /api/bills/folders/[id] failed:", error);
    return ApiError("Failed to update folder", 500);
  }
}

async function handleDelete(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    if (!(await requireAdmin())) return ApiError("Unauthorized", 401);

    const { id } = await params;
    if (!ObjectId.isValid(id)) return ApiError("Invalid ID", 400);

    const db = await getDb();
    const contentColl = db.collection<ContentDocument>("content");

    const folders = await contentColl
      .find(
        { module_type: "bill_folder" },
        { projection: { _id: 1, "payload.parent_id": 1 } },
      )
      .toArray();
    const children = new Map<string, string[]>();
    if (!folders.some((folder) => folder._id.toString() === id))
      return ApiNotFound();
    for (const folder of folders) {
      const parent = (folder.payload as { parent_id?: string }).parent_id;
      if (!parent) continue;
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent)!.push(folder._id.toString());
    }
    // A Set also terminates traversal if legacy data contains a cycle.
    const ids = new Set([id]);
    for (const parent of ids) {
      for (const child of children.get(parent) ?? []) ids.add(child);
    }
    await contentColl.updateMany(
      { module_type: "bill", "payload.folder_id": { $in: [...ids] } },
      {
        $unset: { "payload.folder_id": "" },
        $set: { updated_at: new Date().toISOString() },
      },
    );
    await contentColl.deleteMany({
      module_type: "bill_folder",
      _id: { $in: [...ids].map((value) => new ObjectId(value)) },
    });
    return ApiSuccess({ success: true });
  } catch (error) {
    console.error("DELETE /api/bills/folders/[id] failed:", error);
    return ApiError("Failed to delete folder", 500);
  }
}

export const PUT = withModuleAnalytics("bills", "update_folder", handlePut);

export const DELETE = withModuleAnalytics(
  "bills",
  "delete_folder",
  handleDelete,
);
