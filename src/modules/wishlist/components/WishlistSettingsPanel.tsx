"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { WISHLIST_CURRENCIES, type WishlistSettings } from "../types";

interface WishlistSettingsPanelProps {
  settings: WishlistSettings;
  saving: boolean;
  onUpdate: (updates: Partial<WishlistSettings>) => Promise<boolean>;
  onClose: () => void;
}

export default function WishlistSettingsPanel({
  settings,
  saving,
  onUpdate,
  onClose,
}: WishlistSettingsPanelProps) {
  const [newCategory, setNewCategory] = useState("");

  const handleAddCategory = async () => {
    const trimmed = newCategory.trim();
    if (!trimmed) return;
    if (settings.categories.includes(trimmed)) {
      setNewCategory("");
      return;
    }
    await onUpdate({ categories: [...settings.categories, trimmed] });
    setNewCategory("");
  };

  const handleRemoveCategory = async (category: string) => {
    if (settings.categories.length <= 1) return;
    await onUpdate({
      categories: settings.categories.filter((c) => c !== category),
    });
  };

  return (
    <section
      aria-label="Wishlist settings"
      className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-4"
    >
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">
            Wishlist Preferences
          </h2>
          <p className="text-xs text-zinc-500">
            Defaults for new lists, items, and price formatting.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {saving && (
            <span className="text-xs text-accent font-medium">Saving...</span>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor="wishlist-default-currency"
            className="block text-xs font-medium text-zinc-400 mb-1"
          >
            Default Currency
          </label>
          <select
            id="wishlist-default-currency"
            value={settings.defaultCurrency}
            onChange={(e) => void onUpdate({ defaultCurrency: e.target.value })}
            className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-accent"
          >
            {WISHLIST_CURRENCIES.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="wishlist-number-format"
            className="block text-xs font-medium text-zinc-400 mb-1"
          >
            Number Format
          </label>
          <select
            id="wishlist-number-format"
            value={settings.numberFormat}
            onChange={(e) =>
              void onUpdate({
                numberFormat: e.target
                  .value as WishlistSettings["numberFormat"],
              })
            }
            className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-accent"
          >
            <option value="western">Western (1,000,000)</option>
            <option value="indian">Indian (10,00,000)</option>
          </select>
        </div>
      </div>

      <div className="space-y-2">
        <span className="block text-xs font-medium text-zinc-400">
          Categories
        </span>
        <div className="flex flex-wrap gap-1.5">
          {settings.categories.map((category) => (
            <span
              key={category}
              className="inline-flex items-center gap-1 rounded-full border border-zinc-700/70 bg-zinc-800/70 px-2.5 py-1 text-xs text-zinc-200"
            >
              {category}
              {settings.categories.length > 1 && (
                <button
                  type="button"
                  onClick={() => void handleRemoveCategory(category)}
                  aria-label={`Remove category ${category}`}
                  className="text-zinc-400 hover:text-danger"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </span>
          ))}
        </div>

        <div className="flex items-center gap-2 max-w-xs pt-1">
          <input
            type="text"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void handleAddCategory();
              }
            }}
            placeholder="Add category..."
            aria-label="New category name"
            className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-accent"
          />
          <button
            type="button"
            onClick={() => void handleAddCategory()}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-700"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        </div>
      </div>
    </section>
  );
}
