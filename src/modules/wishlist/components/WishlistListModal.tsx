"use client";

import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { appearance, folderColors, folderIcons } from "./WishlistFolder";
import Dialog from "@/components/ui/Dialog";
import {
  FOLDER_ICONS,
  FOLDER_COLORS,
  WISHLIST_CURRENCIES,
  type WishlistList,
  type WishlistListPayload,
  type WishlistSettings,
} from "../types";

interface WishlistListModalProps {
  isOpen: boolean;
  editingList: WishlistList | null;
  settings: WishlistSettings;
  isSubmitting: boolean;
  error: string;
  onClose: () => void;
  onSubmit: (payload: WishlistListPayload, id?: string) => Promise<void>;
}

function WishlistListModalContent({
  editingList,
  settings,
  isSubmitting,
  error,
  onClose,
  onSubmit,
}: Omit<WishlistListModalProps, "isOpen">) {
  const initial = editingList?.payload;
  const [icon, setIcon] = useState(initial?.icon);
  const [color, setColor] = useState(initial?.color);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [occasion, setOccasion] = useState(initial?.occasion ?? "");
  const [targetDate, setTargetDate] = useState(initial?.target_date ?? "");
  const [budget, setBudget] = useState(
    initial?.budget !== undefined ? String(initial.budget) : "",
  );
  const [currency, setCurrency] = useState(
    initial?.currency || settings.defaultCurrency,
  );
  const [description, setDescription] = useState(initial?.description ?? "");
  const [isArchived, setIsArchived] = useState(Boolean(initial?.is_archived));

  const style = appearance({ title, icon, color });
  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const parsedBudget = budget.trim() === "" ? undefined : Number(budget);
    const payload: WishlistListPayload = {
      title: title.trim(),
      ...style,
      ...(occasion.trim() ? { occasion: occasion.trim() } : {}),
      ...(targetDate.trim() ? { target_date: targetDate.trim() } : {}),
      ...(parsedBudget !== undefined && Number.isFinite(parsedBudget)
        ? { budget: parsedBudget }
        : {}),
      currency,
      ...(description.trim() ? { description: description.trim() } : {}),
      is_archived: isArchived,
    };
    await onSubmit(payload, editingList?._id);
  };

  return (
    <>
      <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800">
        <h2 className="text-lg font-bold text-zinc-50">
          {editingList ? "Edit Wishlist" : "New Wishlist"}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close wishlist modal"
          className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="p-4 sm:p-6 space-y-4 [&_input:not([type=checkbox])]:min-h-11 [&_select]:min-h-11 [&_button]:min-h-11"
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
            htmlFor="wishlist-title"
            className="block text-xs font-medium text-zinc-400 mb-1"
          >
            List Name *
          </label>
          <input
            id="wishlist-title"
            type="text"
            required
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Desk Setup, Birthday 2026"
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-accent"
          />
        </div>

        <fieldset>
          <legend className="mb-1 text-xs font-medium text-zinc-400">
            Folder icon
          </legend>
          <div className="flex flex-wrap gap-1">
            {FOLDER_ICONS.map((name) => {
              const Icon = folderIcons[name];
              return (
                <button
                  key={name}
                  type="button"
                  aria-label={name}
                  aria-pressed={style.icon === name}
                  className="grid size-11 place-items-center rounded-xl hover:bg-zinc-800 aria-pressed:bg-accent/15 aria-pressed:text-accent"
                  onClick={() => setIcon(name)}
                >
                  <Icon className="size-5" />
                </button>
              );
            })}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1 text-xs font-medium text-zinc-400">
            Folder color
          </legend>
          <div className="flex gap-2">
            {FOLDER_COLORS.map((name) => (
              <button
                type="button"
                key={name}
                className={cn(
                  "grid size-11 place-items-center rounded-full aria-pressed:ring-2",
                  folderColors[name],
                )}
                aria-label={name}
                aria-pressed={style.color === name}
                onClick={() => setColor(name)}
              >
                <span className="size-7 rounded-full bg-current" />
              </button>
            ))}
          </div>
        </fieldset>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="wishlist-occasion"
              className="block text-xs font-medium text-zinc-400 mb-1"
            >
              Occasion / Theme
            </label>
            <input
              id="wishlist-occasion"
              type="text"
              maxLength={80}
              value={occasion}
              onChange={(e) => setOccasion(e.target.value)}
              placeholder="e.g., Birthday, Home"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-accent"
            />
          </div>

          <div>
            <label
              htmlFor="wishlist-target-date"
              className="block text-xs font-medium text-zinc-400 mb-1"
            >
              Target Date
            </label>
            <input
              id="wishlist-target-date"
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
              htmlFor="wishlist-budget"
              className="block text-xs font-medium text-zinc-400 mb-1"
            >
              Budget (optional)
            </label>
            <input
              id="wishlist-budget"
              type="number"
              min="0"
              step="any"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              placeholder="1500"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-accent"
            />
          </div>

          <div>
            <label
              htmlFor="wishlist-currency"
              className="block text-xs font-medium text-zinc-400 mb-1"
            >
              Currency
            </label>
            <select
              id="wishlist-currency"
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

        <div>
          <label
            htmlFor="wishlist-description"
            className="block text-xs font-medium text-zinc-400 mb-1"
          >
            Description
          </label>
          <textarea
            id="wishlist-description"
            rows={2}
            maxLength={500}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional notes for this list..."
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-accent"
          />
        </div>

        {editingList && (
          <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isArchived}
              onChange={(e) => setIsArchived(e.target.checked)}
              className="rounded border-zinc-700 bg-zinc-900"
            />
            Archive this wishlist
          </label>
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
              : editingList
                ? "Save List"
                : "Create List"}
          </button>
        </div>
      </form>
    </>
  );
}

export default function WishlistListModal({
  isOpen,
  editingList,
  settings,
  isSubmitting,
  error,
  onClose,
  onSubmit,
}: WishlistListModalProps) {
  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      aria-label={editingList ? "Edit wishlist" : "Create wishlist"}
      className="max-w-lg max-h-[90dvh] overflow-y-auto"
    >
      {isOpen && (
        <WishlistListModalContent
          key={editingList?._id ?? "new"}
          editingList={editingList}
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
