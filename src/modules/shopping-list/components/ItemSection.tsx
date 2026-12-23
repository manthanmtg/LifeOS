"use client";

import { Check, ChevronDown, Pencil, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ShoppingItem } from "../types";

interface ItemRowsProps {
  items: ShoppingItem[];
  purchased?: boolean;
  collapsed?: boolean;
  onToggle: (item: ShoppingItem) => void;
  onEdit: (item: ShoppingItem) => void;
  onDelete?: (item: ShoppingItem) => void;
}
interface ItemSectionProps extends ItemRowsProps {
  onCollapse?: () => void;
  onClear?: () => void;
}

export default function ItemSection({
  items,
  purchased,
  collapsed,
  onCollapse,
  onClear,
  onToggle,
  onEdit,
  onDelete,
}: ItemSectionProps) {
  const label = (
    <>
      {purchased ? "Purchased" : "To buy"}{" "}
      <span className="rounded-lg bg-zinc-800/70 px-2 py-0.5 text-xs tabular-nums text-zinc-300">
        {items.length}
      </span>
    </>
  );
  return (
    <section className="surface min-w-0">
      <div className="flex min-h-14 items-center justify-between border-b border-zinc-800 px-4 @lg:px-6">
        <h2 className="flex items-center gap-2 font-semibold">
          {purchased ? (
            <button
              className="flex min-h-11 items-center gap-2"
              aria-expanded={!collapsed}
              aria-controls="purchased-items"
              onClick={onCollapse}
            >
              {label}
              <ChevronDown
                aria-hidden
                className={cn(
                  "size-4 text-zinc-400",
                  !collapsed && "rotate-180",
                )}
              />
            </button>
          ) : (
            label
          )}
        </h2>
        {purchased && (
          <button
            className="min-h-11 px-2 text-sm text-zinc-400 hover:text-danger"
            onClick={onClear}
          >
            Clear
          </button>
        )}
      </div>
      <ItemRows
        items={items}
        purchased={purchased}
        collapsed={collapsed}
        onToggle={onToggle}
        onEdit={onEdit}
        onDelete={onDelete}
      />
    </section>
  );
}

export function ItemRows({
  items,
  purchased,
  collapsed,
  onToggle,
  onEdit,
  onDelete,
}: ItemRowsProps) {
  return (
    <ul
      id={purchased ? "purchased-items" : undefined}
      hidden={collapsed}
      className="divide-y divide-zinc-800/70"
    >
      {items.map((item) => (
        <li
          key={item.id}
          className="group flex items-center px-3 py-1.5 hover:bg-zinc-800/25 @lg:px-5 max-lg:pr-1"
        >
          <button
            aria-label={`${item.purchased ? "Unmark" : "Mark"} ${item.name}`}
            aria-pressed={item.purchased}
            onClick={() => onToggle(item)}
            className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg px-1 text-left max-lg:min-h-12 max-lg:touch-manipulation max-lg:active:bg-accent/10 max-lg:scroll-m-36 @max-[19rem]:grid @max-[19rem]:grid-cols-[auto_1fr] @max-[19rem]:gap-x-2 @max-[19rem]:gap-y-0"
          >
            <span
              className={cn(
                "grid size-6 max-lg:size-7 @max-[19rem]:row-span-2 shrink-0 place-items-center rounded-lg border-2 transition-colors",
                purchased
                  ? "border-success bg-success text-zinc-950"
                  : "border-zinc-600 group-hover:border-accent",
              )}
            >
              {purchased && (
                <Check aria-hidden className="size-4" strokeWidth={3} />
              )}
            </span>
            <span
              className={cn(
                "min-w-0 flex-1 font-medium max-lg:text-[1.0625rem]",
                purchased ? "text-zinc-400 line-through" : "text-zinc-100",
              )}
            >
              {item.name}
            </span>
            {(item.quantity || item.unit) && (
              <span className="max-w-[40%] rounded-lg bg-zinc-800/60 px-2 py-1 text-sm text-zinc-300 max-lg:font-medium max-lg:text-zinc-200 @max-[19rem]:col-start-2 @max-[19rem]:max-w-full @max-[19rem]:bg-transparent @max-[19rem]:p-0 @max-[19rem]:text-zinc-400">
                {item.quantity} {item.unit}
              </span>
            )}
          </button>
          <button
            aria-label={`Edit ${item.name}`}
            onClick={() => onEdit(item)}
            className="grid size-11 shrink-0 place-items-center rounded-xl text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <Pencil aria-hidden className="size-4" />
          </button>
          {onDelete && (
            <button
              aria-label={`Delete ${item.name}`}
              onClick={() => onDelete(item)}
              className="grid size-11 shrink-0 place-items-center rounded-xl text-zinc-400 hover:bg-danger/10 hover:text-danger"
            >
              <X aria-hidden className="size-4" />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
