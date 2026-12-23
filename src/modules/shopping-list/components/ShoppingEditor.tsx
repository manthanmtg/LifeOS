"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import Dialog from "@/components/ui/Dialog";
import type { ParsedShoppingEntry, ShoppingItem } from "../types";

interface EditorProps {
  title: string;
  item?: ShoppingItem;
  onSave: (entry: ParsedShoppingEntry) => Promise<boolean>;
  onClose: () => void;
  onRemove?: () => void;
}

const field =
  "mt-1 block min-h-11 w-full rounded-xl border border-zinc-700 bg-(--surface) px-3 text-base text-zinc-50";

export default function ShoppingEditor({
  title,
  item,
  onSave,
  onClose,
  onRemove,
}: EditorProps) {
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState(item ? item.name : title);
  const heading = item ? "Edit item" : "Rename list";
  return (
    <Dialog
      isOpen
      aria-label={heading}
      onClose={() => {
        if (!saving) onClose();
      }}
      className="max-h-[90dvh] max-w-md overflow-y-auto p-4 sm:p-6"
    >
      <form
        className="space-y-5 text-sm text-zinc-300"
        onSubmit={async (e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          setSaving(true);
          const saved = await onSave({
            name: name.trim(),
            quantity: data.get("quantity")?.toString().trim() || undefined,
            unit: data.get("unit")?.toString().trim() || undefined,
          });
          setSaving(false);
          if (saved) onClose();
        }}
      >
        <h2 className="text-xl font-semibold text-zinc-50">{heading}</h2>
        <label className="block">
          {item ? "Item name" : "List name"}
          <input
            className={field}
            required
            maxLength={item ? 100 : 200}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        {item && (
          <div className="grid grid-cols-2 gap-3">
            <label>
              Quantity
              <input
                className={field}
                name="quantity"
                maxLength={50}
                defaultValue={item.quantity}
              />
            </label>
            <label>
              Unit
              <input
                className={field}
                name="unit"
                maxLength={20}
                defaultValue={item.unit}
                placeholder="kg, packs…"
              />
            </label>
          </div>
        )}
        <div className="flex flex-wrap justify-end gap-2 font-semibold">
          {onRemove && (
            <button
              type="button"
              aria-label={`Delete ${item?.name}`}
              disabled={saving}
              className="mr-auto grid size-11 place-items-center rounded-xl bg-danger/10 text-danger"
              onClick={onRemove}
            >
              <Trash2 aria-hidden className="size-5" />
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="min-h-11 px-2"
          >
            Cancel
          </button>
          <button
            disabled={saving || !name.trim()}
            className="min-h-11 rounded-xl bg-zinc-50 px-3 text-zinc-950 disabled:opacity-50"
          >
            {saving ? "Saving…" : onRemove ? "Save" : "Save changes"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
