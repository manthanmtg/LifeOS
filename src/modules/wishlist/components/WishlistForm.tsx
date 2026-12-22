"use client";

import { useState, type FormEvent } from "react";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import Dialog from "@/components/ui/Dialog";
import {
  PRIORITY_LABELS,
  STATUS_LABELS,
  WISHLIST_CURRENCIES,
  WISHLIST_PRIORITIES,
  WISHLIST_STATUSES,
  type WishlistItem,
  type WishlistItemPayload,
  type WishlistList,
  type WishlistPriority,
  type WishlistSettings,
  type WishlistStatus,
} from "../types";

interface WishlistFormProps {
  isOpen: boolean;
  editingItem: WishlistItem | null;
  lists: WishlistList[];
  defaultListId?: string;
  settings: WishlistSettings;
  isSubmitting: boolean;
  error: string;
  onClose: () => void;
  onSubmit: (payload: WishlistItemPayload, id?: string) => Promise<void>;
}

function WishlistFormContent({
  editingItem,
  lists,
  defaultListId,
  settings,
  isSubmitting,
  error,
  onClose,
  onSubmit,
}: Omit<WishlistFormProps, "isOpen">) {
  const initial = editingItem?.payload;
  const [title, setTitle] = useState(initial?.title ?? "");
  const [listId, setListId] = useState(
    initial ? (initial.list_id ?? "") : (defaultListId ?? ""),
  );
  const [status, setStatus] = useState<WishlistStatus>(
    initial?.status ?? "wanted",
  );
  const [priority, setPriority] = useState<WishlistPriority>(
    initial?.priority ?? "medium",
  );
  const [category, setCategory] = useState(
    initial?.category || settings.categories[0] || "General",
  );
  const [price, setPrice] = useState(
    initial?.price !== undefined ? String(initial.price) : "",
  );
  const [targetPrice, setTargetPrice] = useState(
    initial?.target_price !== undefined ? String(initial.target_price) : "",
  );
  const [currency, setCurrency] = useState(
    initial?.currency || settings.defaultCurrency,
  );
  const [url, setUrl] = useState(initial?.url ?? "");
  const [imageUrl, setImageUrl] = useState(initial?.image_url ?? "");
  const [store, setStore] = useState(initial?.store ?? "");
  const [recipient, setRecipient] = useState(initial?.recipient ?? "");
  const [targetDate, setTargetDate] = useState(initial?.target_date ?? "");
  const [tagsText, setTagsText] = useState((initial?.tags ?? []).join(", "));
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [showAdvanced, setShowAdvanced] = useState(
    Boolean(
      initial &&
      (initial.target_price !== undefined ||
        initial.image_url ||
        initial.recipient ||
        initial.target_date ||
        (initial.tags && initial.tags.length > 0) ||
        initial.notes),
    ),
  );

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const parsedPrice = price.trim() === "" ? undefined : Number(price);
    const parsedTargetPrice =
      targetPrice.trim() === "" ? undefined : Number(targetPrice);
    const tags = tagsText
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean);

    const payload: WishlistItemPayload = {
      ...(listId ? { list_id: listId } : {}),
      title: title.trim(),
      status,
      ...(status === "wanted" && initial?.reminder_date
        ? { reminder_date: initial.reminder_date }
        : {}),
      ...(status === "purchased" && initial?.purchased_price !== undefined
        ? { purchased_price: initial.purchased_price }
        : {}),
      priority,
      category: category.trim() || "General",
      ...(parsedPrice !== undefined && Number.isFinite(parsedPrice)
        ? { price: parsedPrice }
        : {}),
      ...(parsedTargetPrice !== undefined && Number.isFinite(parsedTargetPrice)
        ? { target_price: parsedTargetPrice }
        : {}),
      currency,
      ...(status === "purchased"
        ? {
            purchased_at:
              editingItem?.payload.purchased_at ?? new Date().toISOString(),
          }
        : {}),
      ...(url.trim() ? { url: url.trim() } : {}),
      ...(imageUrl.trim() ? { image_url: imageUrl.trim() } : {}),
      ...(store.trim() ? { store: store.trim() } : {}),
      ...(recipient.trim() ? { recipient: recipient.trim() } : {}),
      ...(targetDate.trim() ? { target_date: targetDate.trim() } : {}),
      tags,
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    };

    await onSubmit(payload, editingItem?._id);
  };

  return (
    <>
      <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800">
        <h2 className="text-lg font-bold text-zinc-50">
          {editingItem ? "Edit Wish" : "Add Wish"}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close wish form"
          className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="p-4 sm:p-6 space-y-3 overflow-y-auto flex-1 [&_input]:min-h-11 [&_select]:min-h-11 [&_button]:min-h-11"
      >
        {error && (
          <div
            role="alert"
            className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger"
          >
            {error}
          </div>
        )}

        <div>
          <label
            htmlFor="wish-title"
            className="block text-xs font-medium text-zinc-400 mb-1"
          >
            Title *
          </label>
          <input
            id="wish-title"
            type="text"
            required
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Corne Split Keyboard"
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-accent"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="wish-list"
              className="block text-xs font-medium text-zinc-400 mb-1"
            >
              Wishlist
            </label>
            <select
              id="wish-list"
              value={listId}
              onChange={(e) => setListId(e.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-accent"
            >
              <option value="">Inbox</option>
              {lists.map((list) => (
                <option key={list._id} value={list._id}>
                  {list.payload.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="wish-currency"
              className="block text-xs font-medium text-zinc-400 mb-1"
            >
              Currency
            </label>
            <select
              id="wish-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-accent"
            >
              {WISHLIST_CURRENCIES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-3">
          <div>
            <label
              htmlFor="wish-price"
              className="block text-xs font-medium text-zinc-400 mb-1"
            >
              Price
            </label>
            <input
              id="wish-price"
              type="number"
              min="0"
              step="any"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="0.00"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-accent"
            />
          </div>
        </div>
        <div>
          <label
            htmlFor="wish-url"
            className="block text-xs font-medium text-zinc-400 mb-1"
          >
            Product Link
          </label>
          <input
            id="wish-url"
            type="url"
            maxLength={2048}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://..."
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-accent"
          />
        </div>

        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          aria-expanded={showAdvanced}
          aria-controls="wish-extra-details"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:text-accent-hover"
        >
          {showAdvanced ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
          {showAdvanced
            ? "Hide extra details"
            : "More details (priority, store, target price…)"}
        </button>

        {showAdvanced && (
          <div
            id="wish-extra-details"
            className="space-y-3 pt-1 border-t border-zinc-800/70"
          >
            <div className="grid gap-3 pt-2">
              <div>
                <label
                  htmlFor="wish-category"
                  className="block text-xs font-medium text-zinc-400 mb-1"
                >
                  Category
                </label>
                <select
                  id="wish-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-accent"
                >
                  {Array.from(new Set([...settings.categories, category])).map(
                    (cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ),
                  )}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="wish-priority"
                  className="block text-xs font-medium text-zinc-400 mb-1"
                >
                  Priority
                </label>
                <select
                  id="wish-priority"
                  value={priority}
                  onChange={(e) =>
                    setPriority(e.target.value as WishlistPriority)
                  }
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-accent"
                >
                  {WISHLIST_PRIORITIES.map((value) => (
                    <option key={value} value={value}>
                      {PRIORITY_LABELS[value]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="wish-status"
                  className="block text-xs font-medium text-zinc-400 mb-1"
                >
                  Status
                </label>
                <select
                  id="wish-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as WishlistStatus)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-accent"
                >
                  {WISHLIST_STATUSES.map((value) => (
                    <option key={value} value={value}>
                      {STATUS_LABELS[value]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="wish-store"
                  className="block text-xs font-medium text-zinc-400 mb-1"
                >
                  Store / Brand
                </label>
                <input
                  id="wish-store"
                  type="text"
                  maxLength={100}
                  value={store}
                  onChange={(e) => setStore(e.target.value)}
                  placeholder="e.g., Amazon, Keychron"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-accent"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div>
                <label
                  htmlFor="wish-target-price"
                  className="block text-xs font-medium text-zinc-400 mb-1"
                >
                  Target / Deal Price
                </label>
                <input
                  id="wish-target-price"
                  type="number"
                  min="0"
                  step="any"
                  value={targetPrice}
                  onChange={(e) => setTargetPrice(e.target.value)}
                  placeholder="Optional deal price"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label
                  htmlFor="wish-target-date"
                  className="block text-xs font-medium text-zinc-400 mb-1"
                >
                  Target Date
                </label>
                <input
                  id="wish-target-date"
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-accent"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="wish-recipient"
                  className="block text-xs font-medium text-zinc-400 mb-1"
                >
                  Recipient (if gift)
                </label>
                <input
                  id="wish-recipient"
                  type="text"
                  maxLength={100}
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  placeholder="Self or recipient name"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label
                  htmlFor="wish-image-url"
                  className="block text-xs font-medium text-zinc-400 mb-1"
                >
                  Image URL
                </label>
                <input
                  id="wish-image-url"
                  type="url"
                  maxLength={2048}
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-accent"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="wish-tags"
                className="block text-xs font-medium text-zinc-400 mb-1"
              >
                Tags (comma separated)
              </label>
              <input
                id="wish-tags"
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="ergonomic, desk, black-friday"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-accent"
              />
            </div>

            <div>
              <label
                htmlFor="wish-notes"
                className="block text-xs font-medium text-zinc-400 mb-1"
              >
                Notes
              </label>
              <textarea
                id="wish-notes"
                rows={3}
                maxLength={2000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Specs, color variant, gift context..."
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-accent"
              />
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-semibold text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting || !title.trim()}
            className="px-4 py-2 rounded-lg text-xs font-bold bg-accent text-zinc-950 hover:bg-accent-hover disabled:opacity-50"
          >
            {isSubmitting
              ? "Saving..."
              : editingItem
                ? "Save Changes"
                : "Add Wish"}
          </button>
        </div>
      </form>
    </>
  );
}

export default function WishlistForm({
  isOpen,
  editingItem,
  lists,
  defaultListId,
  settings,
  isSubmitting,
  error,
  onClose,
  onSubmit,
}: WishlistFormProps) {
  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      aria-label={editingItem ? "Edit wishlist item" : "Add wishlist item"}
      className="max-w-xl max-h-[90vh] flex flex-col"
    >
      {isOpen && (
        <WishlistFormContent
          key={`${editingItem?._id ?? "new"}-${defaultListId ?? "none"}`}
          editingItem={editingItem}
          lists={lists}
          defaultListId={defaultListId}
          settings={settings}
          isSubmitting={isSubmitting}
          error={error}
          onClose={onClose}
          onSubmit={onSubmit}
        />
      )}
    </Dialog>
  );
}
