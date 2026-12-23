"use client";

import { CircleCheck, ShoppingBasket } from "lucide-react";
import type { ShoppingListDocument } from "../types";
import { formatUpdatedDate, summarizeList } from "../helpers";
import ListActions from "./ListActions";

interface ListCardProps {
  list: ShoppingListDocument;
  onOpen: (listId: string) => void;
  onDuplicate: (list: ShoppingListDocument) => void;
  onDelete: (listId: string) => void;
  isSaving: boolean;
}

export default function ListCard({ list, onOpen, ...actions }: ListCardProps) {
  const { totalItems, remainingItems, completionPercent } = summarizeList(
    list.payload,
  );
  const { is_completed, title, items } = list.payload;
  const preview = items
    .filter((item) => is_completed || !item.purchased)
    .map((item) => item.name);
  return (
    <article className="surface relative flex min-w-0 flex-col p-5 max-lg:p-4 transition-colors hover:border-accent/60">
      <div className="flex items-center justify-between max-lg:absolute max-lg:inset-x-4 max-lg:top-4">
        {is_completed ? (
          <CircleCheck className="size-6 text-success" aria-hidden />
        ) : (
          <ShoppingBasket className="size-6 text-accent" aria-hidden />
        )}
        <div className="-mr-2 -mt-2">
          <ListActions list={list} {...actions} />
        </div>
      </div>
      <h3 className="mt-2 max-lg:mt-0 max-lg:ml-8 max-lg:mr-10 text-lg font-semibold tracking-tight">
        <button
          className="line-clamp-2 text-left [overflow-wrap:anywhere] after:absolute after:inset-0 after:rounded-2xl"
          onClick={() => onOpen(list._id)}
        >
          {title}
        </button>
      </h3>
      <p className="mt-1 mb-6 max-lg:mt-2 max-lg:mb-3 truncate text-sm text-zinc-400">
        {preview.join(", ") ||
          (totalItems ? "Everything picked up" : "Add your first item")}
      </p>
      <div className="mt-auto flex flex-wrap justify-between gap-1 text-xs text-zinc-400">
        <span>{formatUpdatedDate(list.updated_at)}</span>
        <span className="font-semibold text-zinc-200">
          {is_completed
            ? "Completed"
            : totalItems
              ? `${remainingItems} of ${totalItems} left`
              : "0 items"}
        </span>
      </div>
      {!is_completed && (
        <div className="mt-2 h-1.5 rounded-full bg-zinc-800">
          <div
            className="h-full rounded-full bg-accent"
            style={{ width: `${completionPercent}%` }}
          />
        </div>
      )}
    </article>
  );
}
