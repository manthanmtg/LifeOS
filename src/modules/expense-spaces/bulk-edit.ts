import { isCalendarDate } from "@/lib/expense-spaces/validation";
import type {
  BulkExpenseEntry,
  BulkExpenseUpdate,
  ExpenseReceiptAttachment,
  ExpenseSpaceCategory,
} from "./types";

function initialDraft({ payload }: BulkExpenseEntry) {
  return {
    description: payload.description,
    amount: String(payload.amount),
    date: payload.date,
    paid_to: payload.paid_to,
    category_id: payload.category_id,
    subcategory_id: payload.subcategory_id ?? "",
    payment_method: payload.payment_method ?? "",
    reference: payload.reference ?? "",
    notes: payload.notes ?? "",
    receipt_url: payload.receipt_url ?? "",
    tags: payload.tags.join(", "),
    removed: [] as number[],
    added: [] as ExpenseReceiptAttachment[],
  };
}

export type Draft = ReturnType<typeof initialDraft>;

export interface BulkRow {
  entry: BulkExpenseEntry;
  number: number;
  original: Draft;
  draft: Draft;
  error?: string;
}

export function createRow(entry: BulkExpenseEntry, index: number): BulkRow {
  const original = initialDraft(entry);
  return { entry, number: index + 1, original, draft: original };
}

export function editRow(
  row: BulkRow,
  update: (draft: Draft) => Draft,
): BulkRow {
  const draft = update(row.draft);
  const changed = (Object.keys(draft) as (keyof Draft)[]).some((key) =>
    key === "added" || key === "removed"
      ? draft[key].length > 0
      : draft[key] !== row.original[key],
  );
  return { ...row, draft: changed ? draft : row.original, error: undefined };
}

export function toUpdate({
  entry,
  original,
  draft,
}: BulkRow): BulkExpenseUpdate {
  return {
    amount: Number(draft.amount),
    description: draft.description.trim(),
    date: draft.date,
    paid_to: draft.paid_to.trim(),
    category_id: draft.category_id,
    subcategory_id: draft.subcategory_id || undefined,
    payment_method:
      (draft.payment_method as BulkExpenseUpdate["payment_method"]) ||
      undefined,
    reference: draft.reference.trim() || undefined,
    notes: draft.notes.trim() || undefined,
    receipt_url: draft.receipt_url.trim() || undefined,
    tags:
      draft.tags === original.tags
        ? entry.payload.tags
        : draft.tags
            .split(",")
            .map((tag) => tag.trim())
            .filter(Boolean),
    receipts: draft.added.length ? draft.added : undefined,
    bulk_edit: {
      expected_updated_at: entry.updated_at,
      remove_receipts: draft.removed,
    },
  };
}

export function validateRow(row: BulkRow) {
  const input = toUpdate(row);
  if (input.description.length < 2)
    return "Use at least two characters for the description.";
  if (!Number.isFinite(input.amount) || input.amount <= 0)
    return "Enter an amount greater than zero.";
  if (!isCalendarDate(input.date)) return "Enter a valid date.";
  if (!input.paid_to) return "Enter a payee.";
  if (!input.category_id) return "Choose a category.";
  if (input.tags.length > 20 || input.tags.some((tag) => tag.length > 50))
    return "Use up to 20 tags of 50 characters each.";
  if (
    input.receipt_url &&
    (!URL.canParse(input.receipt_url) ||
      !/^https?:\/\//i.test(input.receipt_url))
  )
    return "Enter a valid HTTP or HTTPS receipt URL.";
  if (row.draft.added.length || row.draft.removed.length) {
    const receipts = row.entry.payload.receipts
      .filter((_, index) => !row.draft.removed.includes(index))
      .concat(row.draft.added);
    if (
      receipts.length > 10 ||
      receipts.reduce((sum, file) => sum + file.size, 0) > 10 * 1024 * 1024
    )
      return "Keep up to 10 receipts totaling 10 MB or less.";
  }
}

// Only persist additions still selected when the user saves. An undo or a
// different selection must never remove an existing category from the space.
export function categoriesToSave(
  existing: ExpenseSpaceCategory[],
  categories: ExpenseSpaceCategory[],
  changed: BulkRow[],
) {
  if (categories === existing) return;
  const keep = new Set<string>();
  for (const category of existing) {
    keep.add(category.id);
    for (const child of category.subcategories) keep.add(child.id);
  }
  const before = keep.size;
  for (const { draft } of changed) {
    keep.add(draft.category_id);
    if (draft.subcategory_id) keep.add(draft.subcategory_id);
  }
  if (keep.size === before) return;
  return categories
    .filter((item) => keep.has(item.id))
    .map((item) => ({
      ...item,
      subcategories: item.subcategories.filter((child) => keep.has(child.id)),
    }));
}
