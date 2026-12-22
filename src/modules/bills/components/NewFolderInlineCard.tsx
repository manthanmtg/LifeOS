"use client";

import { useState } from "react";
import { Check, X } from "lucide-react";

export default function NewFolderInlineCard({
  parent,
  creating,
  onSubmit,
  onCancel,
}: {
  parent?: string;
  creating: boolean;
  onSubmit: (name: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  return (
    <form
      className="mb-2 space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim() && !creating) onSubmit(name.trim());
      }}
    >
      {parent && (
        <p className="text-xs text-zinc-400 wrap-anywhere">Inside {parent}</p>
      )}
      <div className="flex gap-1 items-center">
        <input
          type="text"
          autoFocus
          aria-label="Folder name"
          placeholder="Folder name"
          value={name}
          disabled={creating}
          maxLength={100}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") onCancel();
          }}
          className="min-w-0 flex-1 rounded-lg border border-zinc-700 p-2 text-sm"
        />
        <button
          disabled={creating || !name.trim()}
          aria-label="Create folder"
          className="rounded-lg bg-accent p-2 text-zinc-950 disabled:opacity-50"
        >
          <Check size={16} />
        </button>
        <button
          type="button"
          disabled={creating}
          aria-label="Cancel creating folder"
          className="p-2"
          onClick={onCancel}
        >
          <X size={16} />
        </button>
      </div>
    </form>
  );
}
