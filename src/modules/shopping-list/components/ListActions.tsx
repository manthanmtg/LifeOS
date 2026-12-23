"use client";

import { Copy, Ellipsis, Trash2 } from "lucide-react";
import ActionMenu from "@/components/ui/ActionMenu";
import type { ShoppingListDocument } from "../types";

export default function ListActions({
  list,
  onDuplicate,
  onDelete,
  isSaving,
}: {
  list: ShoppingListDocument;
  onDuplicate: (list: ShoppingListDocument) => void;
  onDelete: (id: string) => void;
  isSaving: boolean;
}) {
  return (
    <ActionMenu label={`Actions for ${list.payload.title}`} icon={Ellipsis}>
      <button
        disabled={isSaving}
        className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm hover:bg-zinc-800"
        onClick={() => onDuplicate(list)}
      >
        <Copy className="size-4" aria-hidden />
        Duplicate list
      </button>
      <button
        disabled={isSaving}
        className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm text-danger hover:bg-danger/10"
        onClick={() => onDelete(list._id)}
      >
        <Trash2 className="size-4" aria-hidden />
        Delete list
      </button>
    </ActionMenu>
  );
}
