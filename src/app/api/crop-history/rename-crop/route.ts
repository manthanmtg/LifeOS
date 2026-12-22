import { withModuleAnalytics } from "@/lib/metrics/server";
import { ApiError, ApiSuccess, ApiValidationError } from "@/lib/api-response";
import {
  CropIdConflictError,
  CropNotFoundError,
  CropRenameInputSchema,
  renameCrop,
} from "@/lib/crop-history-rename";
import { getDb } from "@/lib/mongodb";

/**
 * Rename a configured crop: display name and/or stable crop_id. Changing the
 * id migrates existing records and period locks so history stays attached.
 */
async function handlePost(request: Request) {
  try {
    const parsed = CropRenameInputSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) return ApiValidationError(parsed.error.format());

    return ApiSuccess(await renameCrop(await getDb(), parsed.data));
  } catch (error) {
    if (error instanceof CropNotFoundError) return ApiError(error.message, 404);
    if (error instanceof CropIdConflictError)
      return ApiError(error.message, 409);
    console.error("Failed to rename Crop History crop", error);
    return ApiError("Failed to rename crop", 500);
  }
}

export const POST = withModuleAnalytics(
  "crop-history",
  "rename_crop",
  handlePost,
);
