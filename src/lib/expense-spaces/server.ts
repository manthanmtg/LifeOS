import "server-only";

import type { Collection, Document, Filter } from "mongodb";
import type { ContentDocument } from "@/lib/types";
import type {
  BulkExpenseEntry,
  ExpenseSpaceEntryPayload,
} from "@/modules/expense-spaces/types";
import { cookies } from "next/headers";
import { verifyToken } from "@/lib/auth";

export function entryReceipts(payload: ExpenseSpaceEntryPayload) {
  return [
    ...(payload.receipts ?? []),
    ...(payload.receipt ? [payload.receipt] : []),
  ];
}

export function bulkExpenseEntry(
  entry: ContentDocument<ExpenseSpaceEntryPayload>,
): BulkExpenseEntry {
  const {
    amount,
    description,
    paid_to,
    date,
    category_id,
    subcategory_id,
    payment_method,
    reference,
    notes,
    tags,
    receipt_url,
  } = entry.payload;
  return {
    _id: String(entry._id),
    updated_at: entry.updated_at,
    payload: {
      amount,
      description,
      paid_to,
      date,
      category_id,
      subcategory_id,
      payment_method,
      reference,
      notes,
      tags,
      receipt_url,
      receipts: entryReceipts(entry.payload).map(
        ({ filename, content_type, size }) => ({
          filename,
          content_type,
          size,
        }),
      ),
    },
  };
}

export async function aggregateDistinctValues<TSchema extends Document>(
  collection: Collection<TSchema>,
  field: string,
  filter: Filter<TSchema>,
  options: { unwind?: boolean } = {},
): Promise<unknown[]> {
  const fieldPath = `$${field}`;
  const [result] = await collection
    .aggregate<{
      values: unknown[];
    }>([
      { $match: filter },
      ...(options.unwind ? [{ $unwind: fieldPath }] : []),
      { $group: { _id: null, values: { $addToSet: fieldPath } } },
    ])
    .toArray();

  return Array.isArray(result?.values) ? result.values : [];
}

export async function requireExpenseSpacesAdmin() {
  const cookieStore = await cookies();
  const token = cookieStore.get("lifeos_token")?.value;
  return token ? Boolean(await verifyToken(token)) : false;
}

export function logExpenseSpacesRouteError(
  route: string,
  operation: string,
  error: unknown,
) {
  console.error(`[Expense Spaces] ${route} ${operation} failed`, {
    error_type: error instanceof Error ? error.name : "UnknownError",
  });
}
