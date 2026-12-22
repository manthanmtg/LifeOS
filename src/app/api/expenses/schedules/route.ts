import { withModuleAnalytics } from "@/lib/metrics/server";
import { z } from "zod";
import { getDb } from "@/lib/mongodb";
import { ApiError, ApiSuccess, ApiValidationError } from "@/lib/api-response";
import { ExpenseScheduleInputSchema } from "@/lib/schemas";
import {
  createExpenseSchedule,
  deleteExpenseSchedule,
  listExpenseSchedules,
  updateExpenseSchedule,
} from "@/lib/expenses/schedules";

export async function GET() {
  try {
    return ApiSuccess(await listExpenseSchedules(await getDb()));
  } catch {
    return ApiError("Could not load schedules", 500);
  }
}

async function handlePost(request: Request) {
  const parsed = ExpenseScheduleInputSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) return ApiValidationError(parsed.error.flatten());
  try {
    return ApiSuccess(
      await createExpenseSchedule(await getDb(), parsed.data),
      201,
    );
  } catch {
    return ApiError("Could not create schedule", 500);
  }
}

const UpdateSchema = z.strictObject({
  id: z.string().regex(/^[0-9a-f]{24}$/i),
  version: z.iso.datetime(),
  input: ExpenseScheduleInputSchema,
});

async function handlePut(request: Request) {
  const parsed = UpdateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return ApiValidationError(parsed.error.flatten());
  try {
    const { id, version, input } = parsed.data;
    const updated = await updateExpenseSchedule(
      await getDb(),
      id,
      version,
      input,
    );
    return updated
      ? ApiSuccess(updated)
      : ApiError("Schedule changed. Reload it and try again.", 409);
  } catch {
    return ApiError("Could not update schedule", 500);
  }
}

const DeleteSchema = z.strictObject({
  id: z.string().regex(/^[0-9a-f]{24}$/i),
  version: z.iso.datetime(),
});

async function handleDelete(request: Request) {
  const parsed = DeleteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return ApiValidationError(parsed.error.flatten());
  try {
    const { id, version } = parsed.data;
    const deleted = await deleteExpenseSchedule(await getDb(), id, version);
    return deleted
      ? ApiSuccess({ id, deleted: true })
      : ApiError("Schedule changed. Reload it and try again.", 409);
  } catch {
    return ApiError("Could not delete schedule", 500);
  }
}

export const POST = withModuleAnalytics(
  "expenses",
  "create_schedule",
  handlePost,
);

export const PUT = withModuleAnalytics(
  "expenses",
  "update_schedule",
  handlePut,
);

export const DELETE = withModuleAnalytics(
  "expenses",
  "delete_schedule",
  handleDelete,
);
