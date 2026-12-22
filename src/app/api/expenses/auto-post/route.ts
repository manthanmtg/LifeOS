import { recordMutation } from "@/lib/metrics/server";
import { getDb } from "@/lib/mongodb";
import { ApiSuccess, ApiError } from "@/lib/api-response";
import { postRecurringExpenses } from "@/lib/expenses/post-recurring";

export async function POST() {
  try {
    const result = await postRecurringExpenses(await getDb());
    if (result.created > 0) recordMutation("expenses", "auto_post");
    return ApiSuccess(result);
  } catch (error) {
    console.error("POST /api/expenses/auto-post failed:", error);
    return ApiError("Recurring auto-post sweep failed", 500);
  }
}
