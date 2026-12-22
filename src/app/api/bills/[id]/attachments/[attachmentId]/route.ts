import { withModuleAnalytics } from "@/lib/metrics/server";
import { getDb } from "@/lib/mongodb";
import { ContentDocument } from "@/lib/types";
import { ObjectId } from "mongodb";
import { ApiSuccess, ApiError, ApiNotFound } from "@/lib/api-response";
import { cookies } from "next/headers";
import { verifyToken } from "@/lib/auth";
import type { BillPayload } from "@/modules/bills/types";

async function handleDelete(
  _request: Request,
  { params }: { params: Promise<{ id: string; attachmentId: string }> },
) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("lifeos_token")?.value;
    const isAdmin = token ? !!(await verifyToken(token)) : false;
    if (!isAdmin) return ApiError("Unauthorized", 401);

    const { id, attachmentId } = await params;
    if (!ObjectId.isValid(id)) return ApiError("Invalid ID", 400);

    const db = await getDb();
    const contentColl = db.collection<ContentDocument<BillPayload>>("content");

    const billObjectId = new ObjectId(id);

    const updateResult = await contentColl.updateOne(
      {
        _id: billObjectId,
        module_type: "bill",
        "payload.attachments.id": attachmentId,
      },
      {
        $pull: { "payload.attachments": { id: attachmentId } },
        $set: { updated_at: new Date().toISOString() },
      },
    );

    if (updateResult.matchedCount === 0) {
      const existing = await contentColl.findOne(
        { _id: billObjectId, module_type: "bill" },
        { projection: { _id: 1 } },
      );
      if (!existing) return ApiNotFound();
      return ApiNotFound("Attachment not found");
    }

    return ApiSuccess({ success: true });
  } catch (error) {
    console.error(
      "DELETE /api/bills/[id]/attachments/[attachmentId] failed:",
      error,
    );
    return ApiError("Failed to delete attachment", 500);
  }
}

export const DELETE = withModuleAnalytics(
  "bills",
  "delete_attachment",
  handleDelete,
);
