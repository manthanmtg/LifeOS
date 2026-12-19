"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FileText, FolderPlus, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import DocumentUpload from "@/components/ui/DocumentUpload";
import { useDialogAccessibility } from "@/components/ui/Dialog";
import type {
  ExpenseSpaceDocument,
  ExpenseSpaceEntryDocument,
  ExpenseSpaceEntryInput,
  ExpenseReceiptAttachment,
  ExpenseSpaceUpdateInput,
} from "../types";
import { EXPENSE_PAYMENT_METHODS } from "../constants";
import { amountInWords } from "../amount-in-words";
import FuzzyFreeTextInput from "./FuzzyFreeTextInput";

interface Props {
  open: boolean;
  space: ExpenseSpaceDocument;
  entry?: ExpenseSpaceEntryDocument | null;
  mode?: "create" | "edit" | "duplicate";
  payeeSuggestions: string[];
  descriptionSuggestions: string[];
  tagSuggestions: string[];
  onClose: () => void;
  onSave: (input: ExpenseSpaceEntryInput) => Promise<unknown>;
  onSaveSpaceTaxonomy: (
    input: ExpenseSpaceUpdateInput,
  ) => Promise<ExpenseSpaceDocument>;
}

function localToday() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function base64ByteSize(value: string) {
  const padding = value.endsWith("==") ? 2 : value.endsWith("=") ? 1 : 0;
  return Math.floor((value.length * 3) / 4) - padding;
}

const normalize = (value: string) =>
  value.trim().replace(/\s+/g, " ").toLocaleLowerCase("en-US");

function normalizeCategoryPath(value: string) {
  return value
    .trim()
    .replace(/^[\\/]+/, "")
    .replace(/[\\/]+/g, " / ")
    .replace(/_/g, " ")
    .replace(/-(?!\d)|(?<!\d)-/g, " / ")
    .replace(/\s+/g, " ")
    .trim();
}

export default function ExpenseEntryForm({
  open,
  space,
  entry,
  mode = entry ? "edit" : "create",
  payeeSuggestions,
  descriptionSuggestions,
  tagSuggestions,
  onClose,
  onSave,
  onSaveSpaceTaxonomy,
}: Props) {
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(localToday());
  const [description, setDescription] = useState("");
  const [paidTo, setPaidTo] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [subcategoryId, setSubcategoryId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [reference, setReference] = useState("");
  const [tags, setTags] = useState("");
  const [notes, setNotes] = useState("");
  const [receiptUrl, setReceiptUrl] = useState("");
  const [receipts, setReceipts] = useState<ExpenseReceiptAttachment[]>([]);
  const [showInlineCategory, setShowInlineCategory] = useState(false);
  const [showInlineSubcategory, setShowInlineSubcategory] = useState(false);
  const [inlineCategory, setInlineCategory] = useState("");
  const [inlineSubcategory, setInlineSubcategory] = useState("");
  const [inlineCategoryTouched, setInlineCategoryTouched] = useState(false);
  const [inlineSubcategoryTouched, setInlineSubcategoryTouched] =
    useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const amountInputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useDialogAccessibility({
    isOpen: open,
    onClose,
    initialFocusRef: amountInputRef,
  });

  useEffect(() => {
    if (!open) return;
    setAmount(entry?.payload.amount.toString() ?? "");
    setDate(entry?.payload.date ?? localToday());
    setDescription(entry?.payload.description ?? "");
    setPaidTo(entry?.payload.paid_to ?? "");
    setCategoryId(entry?.payload.category_id ?? "");
    setSubcategoryId(entry?.payload.subcategory_id ?? "");
    setPaymentMethod(entry?.payload.payment_method ?? "");
    setReference(entry?.payload.reference ?? "");
    setTags(entry?.payload.tags.join(", ") ?? "");
    setNotes(entry?.payload.notes ?? "");
    setReceiptUrl(entry?.payload.receipt_url ?? "");
    setReceipts([
      ...(entry?.payload.receipts ?? []),
      ...(entry?.payload.receipt ? [entry.payload.receipt] : []),
    ]);
    setShowInlineCategory(false);
    setShowInlineSubcategory(false);
    setInlineCategory("");
    setInlineSubcategory("");
    setInlineCategoryTouched(false);
    setInlineSubcategoryTouched(false);
    setError(null);
  }, [entry, open]);

  const visibleCategories = useMemo(
    () =>
      space.payload.categories.filter(
        (category) =>
          category.is_active || category.id === entry?.payload.category_id,
      ),
    [entry?.payload.category_id, space.payload.categories],
  );
  const selectedCategory = space.payload.categories.find(
    (category) => category.id === categoryId,
  );
  const visibleSubcategories = (selectedCategory?.subcategories ?? []).filter(
    (subcategory) =>
      subcategory.is_active || subcategory.id === entry?.payload.subcategory_id,
  );
  const categoryName = inlineCategory.trim().replace(/\s+/g, " ");
  const subcategoryName = inlineSubcategory.trim().replace(/\s+/g, " ");
  const categoryNameIsDuplicate =
    showInlineCategory &&
    Boolean(categoryName) &&
    space.payload.categories.some(
      (category) => normalize(category.name) === normalize(categoryName),
    );
  const subcategoryNameIsDuplicate =
    showInlineSubcategory &&
    Boolean(subcategoryName) &&
    Boolean(
      selectedCategory?.subcategories.some(
        (subcategory) =>
          normalize(subcategory.name) === normalize(subcategoryName),
      ),
    );
  const categoryNameError = inlineCategoryTouched
    ? !categoryName
      ? "Enter a category name."
      : categoryNameIsDuplicate
        ? "This category already exists."
        : null
    : null;
  const subcategoryNameError = inlineSubcategoryTouched
    ? !subcategoryName
      ? "Enter a subcategory name."
      : subcategoryNameIsDuplicate
        ? `This subcategory already exists under ${selectedCategory?.name ?? "this category"}.`
        : null
    : null;
  const amountWords = amountInWords(amount, space.payload.number_format);

  if (!open) return null;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const numericAmount = Number(amount);
    const categoryIsMissing = showInlineCategory ? !categoryName : !categoryId;
    if (
      !numericAmount ||
      !date ||
      !description.trim() ||
      !paidTo.trim() ||
      categoryIsMissing
    ) {
      if (showInlineCategory) setInlineCategoryTouched(true);
      setError("Amount, date, description, paid to, and category are required");
      return;
    }
    if (showInlineSubcategory && !subcategoryName) {
      setInlineSubcategoryTouched(true);
      setError("Enter a subcategory name or cancel the new subcategory");
      return;
    }
    if (categoryNameIsDuplicate || subcategoryNameIsDuplicate) {
      if (categoryNameIsDuplicate) setInlineCategoryTouched(true);
      if (subcategoryNameIsDuplicate) setInlineSubcategoryTouched(true);
      setError(null);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      let finalCategoryId = categoryId;
      let finalSubcategoryId = subcategoryId || undefined;
      let categories = space.payload.categories;

      if (showInlineCategory && categoryName) {
        finalCategoryId = crypto.randomUUID();
        finalSubcategoryId = subcategoryName ? crypto.randomUUID() : undefined;
        categories = [
          ...categories,
          {
            id: finalCategoryId,
            name: categoryName,
            is_active: true,
            subcategories:
              finalSubcategoryId && subcategoryName
                ? [
                    {
                      id: finalSubcategoryId,
                      name: subcategoryName,
                      is_active: true,
                    },
                  ]
                : [],
          },
        ];
      }

      if (showInlineSubcategory && subcategoryName) {
        const category = categories.find(
          (candidate) => candidate.id === finalCategoryId,
        );
        if (!category) throw new Error("Select a category first");
        finalSubcategoryId = crypto.randomUUID();
        categories = categories.map((candidate) =>
          candidate.id === finalCategoryId
            ? {
                ...candidate,
                subcategories: [
                  ...candidate.subcategories,
                  {
                    id: finalSubcategoryId as string,
                    name: subcategoryName,
                    is_active: true,
                  },
                ],
              }
            : candidate,
        );
      }

      if (
        (showInlineCategory && categoryName) ||
        (showInlineSubcategory && subcategoryName)
      ) {
        await onSaveSpaceTaxonomy({
          name: space.payload.name,
          description: space.payload.description,
          currency: space.payload.currency,
          number_format: space.payload.number_format,
          budget: space.payload.budget,
          status: space.payload.status,
          categories,
          expected_updated_at: space.updated_at,
        });
      }

      await onSave({
        amount: numericAmount,
        date,
        description: description.trim(),
        paid_to: paidTo.trim().replace(/\s+/g, " "),
        category_id: finalCategoryId,
        ...(finalSubcategoryId ? { subcategory_id: finalSubcategoryId } : {}),
        ...(paymentMethod
          ? {
              payment_method:
                paymentMethod as ExpenseSpaceEntryInput["payment_method"],
            }
          : {}),
        ...(reference.trim() ? { reference: reference.trim() } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
        tags: tags
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean),
        ...(receiptUrl.trim() ? { receipt_url: receiptUrl.trim() } : {}),
        receipts,
      });
      onClose();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to save expense",
      );
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    "mt-2 h-11 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 text-base text-zinc-50 outline-none focus:border-accent focus:ring-2 focus:ring-accent/20";

  return (
    <div className="fixed inset-0 z-[110] flex items-end justify-center bg-zinc-950/70 backdrop-blur-sm sm:items-center sm:p-6">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="expense-entry-title"
        className="max-h-[94dvh] w-full overflow-y-auto rounded-t-3xl border border-zinc-800 bg-zinc-950 p-5 shadow-2xl sm:max-w-3xl sm:rounded-3xl sm:p-7"
      >
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent">
              {space.payload.currency} ledger
            </p>
            <h2
              id="expense-entry-title"
              className="mt-2 text-2xl font-bold text-zinc-50"
            >
              {mode === "duplicate"
                ? "Duplicate expense"
                : mode === "edit"
                  ? "Edit expense"
                  : "Add expense"}
            </h2>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close expense form"
            onClick={onClose}
            className="h-11 w-11"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </Button>
        </div>

        <form
          aria-label="Expense details"
          onSubmit={submit}
          className="space-y-5"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-zinc-200">
              Amount *
              <input
                ref={amountInputRef}
                aria-label="Amount"
                type="number"
                inputMode="decimal"
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                className={inputClass}
              />
              {amountWords && (
                <span className="mt-2 block text-xs font-normal text-zinc-500">
                  {amountWords}
                </span>
              )}
            </label>
            <label className="text-sm font-medium text-zinc-200">
              Date *
              <input
                aria-label="Date"
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className={inputClass}
              />
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="text-sm font-medium text-zinc-200">
              <label htmlFor="expense-description">Description *</label>
              <FuzzyFreeTextInput
                id="expense-description"
                label="Description"
                value={description}
                suggestions={descriptionSuggestions}
                maxLength={200}
                onChange={setDescription}
                className={inputClass}
              />
            </div>
            <div className="text-sm font-medium text-zinc-200">
              <label htmlFor="expense-paid-to">Paid to *</label>
              <FuzzyFreeTextInput
                id="expense-paid-to"
                label="Paid to"
                value={paidTo}
                suggestions={payeeSuggestions}
                maxLength={120}
                onChange={setPaidTo}
                className={inputClass}
              />
            </div>
          </div>

          <fieldset className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
            <legend className="px-1 text-sm font-semibold text-zinc-200">
              Category path
            </legend>
            {showInlineCategory ? (
              <div
                id="new-category-editor"
                className="rounded-2xl border border-accent/30 bg-accent/5 p-4"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
                      <FolderPlus aria-hidden="true" className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="font-semibold text-zinc-100">
                        Create a category
                      </p>
                      <p className="mt-1 text-xs leading-5 text-zinc-400">
                        It will be added to this Expense Space when you save the
                        expense.
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    aria-label="Choose existing category"
                    onClick={() => {
                      setShowInlineCategory(false);
                      setInlineCategory("");
                      setInlineSubcategory("");
                      setInlineCategoryTouched(false);
                      setInlineSubcategoryTouched(false);
                      setError(null);
                    }}
                    className="h-11 shrink-0 self-start"
                  >
                    <X aria-hidden="true" className="mr-2 h-4 w-4" />
                    Choose existing
                  </Button>
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <label className="text-sm font-medium text-zinc-200">
                    Category name *
                    <input
                      aria-label="Category name"
                      aria-invalid={Boolean(categoryNameError)}
                      aria-describedby={
                        categoryNameError ? "category-name-error" : undefined
                      }
                      autoFocus
                      value={inlineCategory}
                      onChange={(event) => {
                        setInlineCategory(
                          normalizeCategoryPath(event.target.value),
                        );
                        setError(null);
                      }}
                      onBlur={() => setInlineCategoryTouched(true)}
                      maxLength={80}
                      placeholder="e.g. Materials"
                      className={inputClass}
                    />
                    {categoryNameError && (
                      <span
                        id="category-name-error"
                        role="alert"
                        className="mt-2 block text-xs font-normal text-danger"
                      >
                        {categoryNameError}
                      </span>
                    )}
                  </label>
                  <label className="text-sm font-medium text-zinc-200">
                    First subcategory (optional)
                    <input
                      aria-label="First subcategory"
                      value={inlineSubcategory}
                      onChange={(event) =>
                        setInlineSubcategory(
                          normalizeCategoryPath(event.target.value),
                        )
                      }
                      maxLength={80}
                      placeholder="e.g. Flooring"
                      className={inputClass}
                    />
                    <span className="mt-2 block text-xs font-normal leading-5 text-zinc-500">
                      Create both now, or add subcategories later.
                    </span>
                  </label>
                </div>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="expense-category"
                    className="text-sm font-medium text-zinc-300"
                  >
                    Category *
                  </label>
                  <select
                    id="expense-category"
                    aria-label="Category"
                    value={categoryId}
                    onChange={(event) => {
                      setCategoryId(event.target.value);
                      setSubcategoryId("");
                      setShowInlineSubcategory(false);
                      setInlineSubcategory("");
                      setInlineSubcategoryTouched(false);
                      setError(null);
                    }}
                    className={inputClass}
                  >
                    <option value="">Select a category</option>
                    {visibleCategories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                        {category.is_active ? "" : " (Archived)"}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    variant="ghost"
                    aria-controls="new-category-editor"
                    onClick={() => {
                      setShowInlineCategory(true);
                      setShowInlineSubcategory(false);
                      setInlineCategory("");
                      setInlineSubcategory("");
                      setInlineCategoryTouched(false);
                      setInlineSubcategoryTouched(false);
                      setError(null);
                    }}
                    className="mt-1 h-11 px-2 text-accent hover:text-accent"
                  >
                    <Plus aria-hidden="true" className="mr-2 h-4 w-4" />
                    New category
                  </Button>
                </div>

                <div>
                  {showInlineSubcategory ? (
                    <div
                      id="new-subcategory-editor"
                      className="rounded-2xl border border-accent/30 bg-accent/5 p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-zinc-200">
                            New subcategory
                          </p>
                          <p className="mt-1 text-xs leading-5 text-zinc-500">
                            Added under {selectedCategory?.name} when you save.
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label="Choose existing subcategory"
                          onClick={() => {
                            setShowInlineSubcategory(false);
                            setInlineSubcategory("");
                            setInlineSubcategoryTouched(false);
                            setError(null);
                          }}
                          className="h-11 w-11 shrink-0"
                        >
                          <X aria-hidden="true" className="h-4 w-4" />
                        </Button>
                      </div>
                      <label className="mt-3 block text-sm font-medium text-zinc-200">
                        New subcategory name *
                        <input
                          aria-label="New subcategory name"
                          aria-invalid={Boolean(subcategoryNameError)}
                          aria-describedby={
                            subcategoryNameError
                              ? "subcategory-name-error"
                              : undefined
                          }
                          autoFocus
                          value={inlineSubcategory}
                          onChange={(event) => {
                            setInlineSubcategory(
                              normalizeCategoryPath(event.target.value),
                            );
                            setError(null);
                          }}
                          onBlur={() => setInlineSubcategoryTouched(true)}
                          maxLength={80}
                          placeholder="e.g. Produce"
                          className={inputClass}
                        />
                        {subcategoryNameError && (
                          <span
                            id="subcategory-name-error"
                            role="alert"
                            className="mt-2 block text-xs font-normal text-danger"
                          >
                            {subcategoryNameError}
                          </span>
                        )}
                      </label>
                    </div>
                  ) : (
                    <>
                      <label
                        htmlFor="expense-subcategory"
                        className="text-sm font-medium text-zinc-300"
                      >
                        Subcategory
                      </label>
                      <select
                        id="expense-subcategory"
                        aria-label="Subcategory"
                        value={subcategoryId}
                        onChange={(event) =>
                          setSubcategoryId(event.target.value)
                        }
                        className={inputClass}
                      >
                        <option value="">No subcategory</option>
                        {visibleSubcategories.map((subcategory) => (
                          <option key={subcategory.id} value={subcategory.id}>
                            {subcategory.name}
                            {subcategory.is_active ? "" : " (Archived)"}
                          </option>
                        ))}
                      </select>
                      {categoryId ? (
                        <Button
                          type="button"
                          variant="ghost"
                          aria-controls="new-subcategory-editor"
                          onClick={() => {
                            setShowInlineSubcategory(true);
                            setInlineSubcategory("");
                            setInlineSubcategoryTouched(false);
                            setError(null);
                          }}
                          className="mt-1 h-11 px-2 text-accent hover:text-accent"
                        >
                          <Plus aria-hidden="true" className="mr-2 h-4 w-4" />
                          New subcategory
                        </Button>
                      ) : (
                        <p className="mt-2 text-xs leading-5 text-zinc-500">
                          Choose a category first to add a subcategory.
                        </p>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-zinc-200">
              Payment method
              <select
                value={paymentMethod}
                onChange={(event) => setPaymentMethod(event.target.value)}
                className={inputClass}
              >
                <option value="">Not specified</option>
                {EXPENSE_PAYMENT_METHODS.map((method) => (
                  <option key={method}>{method}</option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium text-zinc-200">
              Reference
              <input
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                maxLength={120}
                className={inputClass}
              />
            </label>
          </div>
          <div className="block text-sm font-medium text-zinc-200">
            <label htmlFor="expense-tags">Tags</label>
            <FuzzyFreeTextInput
              id="expense-tags"
              label="Tags"
              value={tags}
              suggestions={tagSuggestions}
              onChange={setTags}
              className={inputClass}
              placeholder="materials, phase one"
              describedBy="expense-tags-help"
              tagMode
            />
            <span
              id="expense-tags-help"
              className="mt-1 block text-xs font-normal text-zinc-500"
            >
              Separate up to 20 tags with commas. Suggestions use the current
              tag only.
            </span>
          </div>
          <label className="block text-sm font-medium text-zinc-200">
            Notes
            <textarea
              aria-describedby="expense-notes-help"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              maxLength={2000}
              rows={3}
              className="mt-2 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2.5 text-base text-zinc-50 outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
            />
          </label>
          <p id="expense-notes-help" className="-mt-3 text-xs text-zinc-400">
            Notes are visible to anyone with an active share link.
          </p>
          <div className="block text-sm font-medium text-zinc-200">
            <p>Receipts</p>
            {receipts.length > 0 && (
              <ul className="mt-2 space-y-2" aria-label="Attached receipts">
                {receipts.map((receipt, index) => (
                  <li
                    key={`${receipt.filename}-${index}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900 p-3"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <FileText
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 text-accent"
                      />
                      <span className="truncate text-sm text-zinc-200">
                        {receipt.filename}
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      aria-label={`Remove receipt ${index + 1}: ${receipt.filename}`}
                      onClick={() =>
                        setReceipts((current) =>
                          current.filter(
                            (_, candidateIndex) => candidateIndex !== index,
                          ),
                        )
                      }
                      className="h-9 px-3 text-sm"
                    >
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-2">
              <DocumentUpload
                inputLabel="Upload receipts"
                helpText="Images, PDFs, spreadsheets, and other files — max 5 MB each, 10 MB combined"
                onUpload={async (file) => {
                  setReceipts((current) => [
                    ...current,
                    {
                      ...file,
                      size: base64ByteSize(file.data),
                    },
                  ]);
                }}
              />
            </div>
            {receiptUrl && (
              <p className="mt-2 text-xs font-normal text-zinc-500">
                Existing receipt link will be retained.
              </p>
            )}
          </div>

          {error && (
            <p
              role="alert"
              aria-live="assertive"
              className="rounded-xl border border-danger/30 bg-danger-muted/20 p-3 text-sm text-danger"
            >
              {error}
            </p>
          )}

          <div className="flex flex-col-reverse gap-3 border-t border-zinc-800 pt-5 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="ghost"
              onClick={onClose}
              className="h-11"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={saving}
              aria-label={saving ? "Saving expense" : undefined}
              className="h-11"
            >
              {saving
                ? "Saving…"
                : mode === "edit"
                  ? "Save expense"
                  : "Add expense"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
