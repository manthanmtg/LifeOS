"use client";

import { memo, useState } from "react";
import { ChevronDown, Paperclip, RotateCcw, X } from "lucide-react";
import FuzzyFreeTextInput from "./FuzzyFreeTextInput";
import BulkCategoryPicker from "./BulkCategoryPicker";
import DocumentUpload from "@/components/ui/DocumentUpload";
import { cn } from "@/lib/utils";
import { EXPENSE_PAYMENT_METHODS } from "../constants";
import { validateRow, type BulkRow, type Draft } from "../bulk-edit";
import type { ExpenseSpaceCategory } from "../types";

export const columns =
  "grid grid-cols-[2rem_minmax(0,1fr)_6.5rem_2.75rem] items-center gap-1 px-1 sm:grid-cols-[2.75rem_minmax(0,1fr)_8rem_4rem] sm:px-3 lg:grid-cols-[2.75rem_1.6fr_0.85fr_9.5rem_1.1fr_1fr_1fr_1fr_4rem] lg:gap-2";

const field =
  "h-10 min-w-0 w-full rounded-lg border border-transparent bg-transparent px-2 text-base text-zinc-100 outline-none placeholder:text-zinc-500 hover:border-zinc-700 hover:bg-zinc-900 focus:border-accent focus:bg-zinc-950 focus:ring-2 focus:ring-accent/20 sm:text-sm [&_option]:bg-zinc-900";
const label =
  "grid min-w-0 gap-1 text-xs font-medium text-zinc-400 [&>*]:border-zinc-800 [&>*]:bg-zinc-950";

interface Props {
  row: BulkRow;
  descriptions: string[];
  categories: ExpenseSpaceCategory[];
  onAddOption: (name: string, parentId?: string) => string;
  onEdit: (id: string, update: (draft: Draft) => Draft) => void;
  onUploading: (busy: boolean) => void;
}

export default memo(function BulkExpenseRow({
  row,
  descriptions,
  categories,
  onAddOption,
  onEdit,
  onUploading,
}: Props) {
  const [expanded, setExpanded] = useState(false);
  const { entry, number, draft, original } = row;
  const changed = draft !== original;
  const error = row.error ?? (changed && validateRow(row));
  const category = categories.find((item) => item.id === draft.category_id);
  const count =
    entry.payload.receipts.length - draft.removed.length + draft.added.length;
  const patch = (changes: Partial<Draft>) =>
    onEdit(entry._id, (current) => ({ ...current, ...changes }));
  const fieldClass = (key: keyof Draft, classes?: string) =>
    cn(
      field,
      classes,
      draft[key] !== original[key] && "border-accent/40 bg-accent/10",
    );
  const bind = (
    key: Exclude<keyof Draft, "added" | "removed">,
    name: string,
    classes?: string,
  ) => ({
    title: name,
    "aria-label": `${name}, row ${number}`,
    value: draft[key],
    onChange: (
      e: React.ChangeEvent<
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >,
    ) => patch({ [key]: e.target.value }),
    className: fieldClass(key, classes),
  });

  return (
    <div
      role="group"
      aria-label={`Expense ${number}`}
      className={cn(
        "border-b border-zinc-800/80 hover:bg-zinc-900/40 focus-within:bg-zinc-900/60",
        changed && "border-l-2 border-l-accent bg-accent/5",
        error && "border-l-danger bg-danger/5",
      )}
    >
      <div className={cn(columns, "py-1.5")}>
        {changed ? (
          <button
            type="button"
            aria-label={`Undo row ${number}`}
            title="Undo row"
            className="grid h-10 place-items-center rounded-lg text-accent hover:bg-accent/15"
            onClick={() => onEdit(entry._id, () => original)}
          >
            <RotateCcw size={16} />
          </button>
        ) : (
          <span className="text-center text-xs tabular-nums text-zinc-500">
            {number}
          </span>
        )}
        <FuzzyFreeTextInput
          inGrid
          id={`bulk-description-${number}`}
          label={`Description, row ${number}`}
          value={draft.description}
          onChange={(description) => patch({ description })}
          suggestions={descriptions}
          className={fieldClass("description")}
          maxLength={200}
          placeholder="Description"
        />
        <input
          {...bind(
            "amount",
            "Amount",
            "text-right font-semibold tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none",
          )}
          inputMode="decimal"
          type="number"
          step="any"
          min="0"
        />
        <div
          className={cn(
            expanded
              ? "col-span-full row-start-2 grid grid-cols-2 gap-2 p-2"
              : "hidden",
            "lg:contents max-lg:[&_input]:border-zinc-800 max-lg:[&_select]:border-zinc-800",
          )}
        >
          <label className="grid min-w-0 gap-1 text-xs text-zinc-400 lg:contents">
            <span className="lg:hidden">Date</span>
            <input {...bind("date", "Date")} type="date" />
          </label>
          <label className="grid min-w-0 gap-1 text-xs text-zinc-400 lg:contents">
            <span className="lg:hidden">Paid to</span>
            <input
              {...bind("paid_to", "Paid to")}
              maxLength={120}
              placeholder="Payee"
            />
          </label>
          <div className="grid min-w-0 gap-1 text-xs text-zinc-400 lg:contents">
            <span className="lg:hidden">Category</span>
            <BulkCategoryPicker
              label={`Category, row ${number}`}
              className={fieldClass("category_id")}
              value={draft.category_id}
              original={original.category_id}
              options={categories}
              onSelect={(id) => patch({ category_id: id, subcategory_id: "" })}
              onCreate={(name) => onAddOption(name)}
            />
          </div>
          <div className="grid min-w-0 gap-1 text-xs text-zinc-400 lg:contents">
            <span className="lg:hidden">Subcategory</span>
            <BulkCategoryPicker
              label={`Subcategory, row ${number}`}
              className={fieldClass("subcategory_id")}
              value={draft.subcategory_id}
              original={original.subcategory_id}
              options={category?.subcategories ?? []}
              parent={category?.name}
              onSelect={(id) => patch({ subcategory_id: id })}
              onCreate={(name) => onAddOption(name, draft.category_id)}
            />
          </div>
          <label className="grid min-w-0 gap-1 text-xs text-zinc-400 lg:contents">
            <span className="lg:hidden">Payment method</span>
            <select {...bind("payment_method", "Payment method")}>
              <option value="">None</option>
              {EXPENSE_PAYMENT_METHODS.map((method) => (
                <option key={method}>{method}</option>
              ))}
            </select>
          </label>
        </div>
        <button
          type="button"
          aria-expanded={expanded}
          aria-label={`Details for row ${number}`}
          title="More fields and receipts"
          onClick={() => setExpanded(!expanded)}
          className="flex h-10 items-center justify-center gap-1 rounded-lg text-xs text-zinc-400 hover:bg-zinc-800 aria-expanded:text-accent"
        >
          {count > 0 && (
            <>
              <Paperclip size={13} />
              {count}
            </>
          )}
          <ChevronDown
            size={16}
            className={cn("transition-transform", expanded && "rotate-180")}
          />
        </button>
      </div>
      {error && (
        <p role="alert" className="px-4 pb-2 text-sm text-danger">
          Row {number} · {error}
        </p>
      )}
      {expanded && (
        <div className="grid items-start gap-3 px-4 pb-4 sm:grid-cols-2 lg:grid-cols-3 lg:pl-17">
          <div className="grid content-start gap-3">
            <label className={label}>
              Reference
              <input {...bind("reference", "Reference")} maxLength={120} />
            </label>
            <label className={label}>
              Tags (comma-separated)
              <input {...bind("tags", "Tags")} />
            </label>
          </div>
          <label className={label}>
            Notes · visible on shared links
            <textarea
              {...bind("notes", "Notes", "h-26 py-2")}
              maxLength={2000}
            />
          </label>
          <div className="grid gap-2 sm:col-span-2 lg:col-span-1">
            <label className={label}>
              Receipt URL
              <input
                {...bind("receipt_url", "Receipt URL")}
                type="url"
                maxLength={2048}
                placeholder="https://"
              />
            </label>
            {[...entry.payload.receipts, ...draft.added].map((file, index) => {
              if (draft.removed.includes(index)) return null;
              const addedIndex = index - entry.payload.receipts.length;
              return (
                <button
                  type="button"
                  key={index}
                  className="flex min-w-0 items-center justify-between gap-2 text-sm text-zinc-300 hover:text-danger"
                  aria-label={`Remove ${file.filename}`}
                  onClick={() =>
                    patch(
                      addedIndex < 0
                        ? { removed: [...draft.removed, index] }
                        : {
                            added: draft.added.filter(
                              (_, i) => i !== addedIndex,
                            ),
                          },
                    )
                  }
                >
                  <span className="truncate">{file.filename}</span>
                  <span className="ml-auto shrink-0 text-xs text-zinc-400">
                    {Math.ceil(file.size / 1024)} KB
                  </span>
                  <X size={16} />
                </button>
              );
            })}
            <DocumentUpload
              variant="compact"
              inputLabel={`Upload receipts, row ${number}`}
              helpText="5 MB per file · 10 MB total"
              onUploadingChange={onUploading}
              onUpload={async (file) => {
                const size = Math.floor(
                  (file.data.replace(/=+$/, "").length * 3) / 4,
                );
                onEdit(entry._id, (current) => ({
                  ...current,
                  added: [...current.added, { ...file, size }],
                }));
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
});
