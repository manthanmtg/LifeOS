import { withModuleAnalytics } from "@/lib/metrics/server";
import { ApiError, ApiSuccess, ApiValidationError } from "@/lib/api-response";
import {
  CropPeriodConflict,
  CropPeriodSchema,
  listLockedCropPeriods,
  setCropPeriodLock,
} from "@/lib/crop-history-locks";
import { getDb } from "@/lib/mongodb";
import { z } from "zod";

const lockInput = CropPeriodSchema.extend({ locked: z.boolean() });

export async function GET(request: Request) {
  try {
    const cropId = CropPeriodSchema.shape.crop_id.safeParse(
      new URL(request.url).searchParams.get("crop_id"),
    );
    if (!cropId.success) return ApiValidationError(cropId.error.format());

    return ApiSuccess(await listLockedCropPeriods(await getDb(), cropId.data));
  } catch (error) {
    console.error("Failed to read Crop History locks", error);
    return ApiError("Failed to read Crop History locks", 500);
  }
}

async function handlePut(request: Request) {
  try {
    const parsed = lockInput.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return ApiValidationError(parsed.error.format());

    const { locked, ...period } = parsed.data;
    return ApiSuccess(await setCropPeriodLock(await getDb(), period, locked));
  } catch (error) {
    if (error instanceof CropPeriodConflict)
      return ApiError(error.message, 409);
    console.error("Failed to change Crop History lock", error);
    return ApiError("Failed to change Crop History lock", 500);
  }
}

export const PUT = withModuleAnalytics(
  "crop-history",
  "update_period_lock",
  handlePut,
);
