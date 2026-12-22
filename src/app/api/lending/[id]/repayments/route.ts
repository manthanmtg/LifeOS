import { withModuleAnalytics } from "@/lib/metrics/server";
import { isDeepStrictEqual } from "node:util";
import { ObjectId } from "mongodb";
import { ApiError, ApiNotFound, ApiSuccess } from "@/lib/api-response";
import { getDb } from "@/lib/mongodb";
import type { ContentDocument } from "@/lib/types";
import {
  BorrowerIdSchema,
  LENDING_TYPE,
  outstanding,
  RepaymentSchema,
  type LendingLoan,
} from "@/modules/lending/model";

async function handlePost(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const id = BorrowerIdSchema.safeParse((await params).id);
  if (!id.success) return ApiError("Invalid loan ID.", 400);

  const input = RepaymentSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!input.success) return ApiError(input.error.issues[0].message, 400);
  const payment = input.data;

  try {
    const db = await getDb();
    const loans = db.collection<ContentDocument<LendingLoan>>("content");
    const filter = { _id: new ObjectId(id.data), module_type: LENDING_TYPE };

    for (let attempt = 0; attempt < 3; attempt++) {
      const record = await loans.findOne(filter);
      if (!record) return ApiNotFound("Loan not found.");
      const loan = record.payload;

      const existing = loan.repayments.find((entry) => entry.id === payment.id);
      if (existing) {
        return isDeepStrictEqual(existing, payment)
          ? ApiSuccess({ _id: record._id, payload: loan })
          : ApiError(
              "This repayment was already recorded with different details.",
              409,
            );
      }
      if (payment.paid_on < loan.lent_on) {
        return ApiError(
          "Repayment date must be on or after the loan date.",
          400,
        );
      }
      if (payment.amount > outstanding(loan)) {
        return ApiError("Repayment exceeds the outstanding balance.", 400);
      }

      // Compare the exact history used to calculate the balance before appending.
      const updated = await loans.findOneAndUpdate(
        { ...filter, "payload.repayments": loan.repayments },
        {
          $push: { "payload.repayments": payment },
          $set: { updated_at: new Date().toISOString() },
        },
        { returnDocument: "after" },
      );
      if (updated)
        return ApiSuccess({ _id: updated._id, payload: updated.payload }, 201);
    }

    return ApiError("The loan changed while saving. Please try again.", 409);
  } catch (error) {
    console.error("POST /api/lending/[id]/repayments failed:", error);
    return ApiError("Unable to record this repayment.");
  }
}

export const POST = withModuleAnalytics(
  "lending",
  "create_repayment",
  handlePost,
);
