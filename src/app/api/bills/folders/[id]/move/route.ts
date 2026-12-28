import { withModuleAnalytics } from "@/lib/metrics/server";
import { getDb } from "@/lib/mongodb";
import { ContentDocument } from "@/lib/types";
import { ObjectId } from "mongodb";
import {
  ApiSuccess,
  ApiError,
  ApiNotFound,
  ApiValidationError,
} from "@/lib/api-response";
import { cookies } from "next/headers";
import { verifyToken } from "@/lib/auth";
import { z } from "zod";

async function handlePut(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("lifeos_token")?.value;
    const isAdmin = token ? !!(await verifyToken(token)) : false;
    if (!isAdmin) return ApiError("Unauthorized", 401);

    const { id } = await params;
    if (!ObjectId.isValid(id)) return ApiError("Invalid ID", 400);

    const body = await request.json().catch(() => ({}));
    const parsed = z
      .object({ parent_id: z.string().nullable() })
      .safeParse(body);
    if (!parsed.success) return ApiValidationError(parsed.error.format());
    const { parent_id } = parsed.data;

    const db = await getDb();
    const contentColl = db.collection<ContentDocument>("content");

    const existing = await contentColl.findOne({
      _id: new ObjectId(id),
      module_type: "bill_folder",
    });
    if (!existing) return ApiNotFound();

    // Prevent moving a folder into itself or its descendants
    if (parent_id) {
      if (!ObjectId.isValid(parent_id))
        return ApiError("Invalid parent ID", 400);
      if (parent_id === id)
        return ApiError("Cannot move folder into itself", 400);

      // Build a parent lookup once to validate target existence and prevent cycles
      const allFolders = await contentColl
        .find(
          { module_type: "bill_folder" },
          { projection: { _id: 1, "payload.parent_id": 1 } },
        )
        .toArray();

      const parentById = new Map<string, string | undefined>();
      for (const folder of allFolders) {
        if (!folder._id) continue;
        const folderParentId = (
          folder.payload as { parent_id?: string } | undefined
        )?.parent_id;
        parentById.set(folder._id.toString(), folderParentId);
      }

      if (!parentById.has(parent_id)) {
        return ApiError("Target parent folder not found", 404);
      }

      const visited = new Set<string>([parent_id]);
      let currentParentId = parentById.get(parent_id);
      while (currentParentId && !visited.has(currentParentId)) {
        if (currentParentId === id) {
          return ApiError("Cannot move folder into its own descendant", 400);
        }
        visited.add(currentParentId);
        currentParentId = parentById.get(currentParentId);
      }
    }

    const updateFields: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (parent_id) {
      updateFields["payload.parent_id"] = parent_id;
    }

    const unsetFields: Record<string, string> = {};
    if (!parent_id) {
      unsetFields["payload.parent_id"] = "";
    }

    const updateOp: Record<string, unknown> = { $set: updateFields };
    if (Object.keys(unsetFields).length > 0) {
      updateOp.$unset = unsetFields;
    }

    await contentColl.updateOne({ _id: new ObjectId(id) }, updateOp);

    return ApiSuccess({ success: true });
  } catch (error) {
    console.error("PUT /api/bills/folders/[id]/move failed:", error);
    return ApiError("Failed to move folder", 500);
  }
}

export const PUT = withModuleAnalytics("bills", "move_folder", handlePut);
