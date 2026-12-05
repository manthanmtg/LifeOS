import { getDb } from "@/lib/mongodb";
import { ApiSuccess, ApiError } from "@/lib/api-response";
import { postRecurringExpenses } from "@/lib/expenses/post-recurring";

export async function POST() {
  try {
    return ApiSuccess(await postRecurringExpenses(await getDb()));
  } catch (error) {
    console.error("POST /api/expenses/auto-post failed:", error);
    return ApiError("Recurring auto-post sweep failed", 500);
  }
}
