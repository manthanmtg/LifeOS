import { z } from "zod";
import { getDb } from "@/lib/mongodb";
import { ApiError, ApiSuccess, ApiValidationError } from "@/lib/api-response";
import { ExpenseScheduleInputSchema } from "@/lib/schemas";
import {
  createExpenseSchedule,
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

export async function POST(request: Request) {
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

export async function PUT(request: Request) {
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
