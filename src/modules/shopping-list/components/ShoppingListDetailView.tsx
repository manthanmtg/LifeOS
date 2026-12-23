"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  CircleCheck,
  Pencil,
  Plus,
  RotateCcw,
  ShoppingBasket,
} from "lucide-react";
import { cn } from "@/lib/utils";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import ItemSection from "./ItemSection";
import ShoppingEditor from "./ShoppingEditor";
import ListActions from "./ListActions";
import {
  parseShoppingLines,
  partitionItems,
  validateShoppingEntry,
} from "../helpers";
import type {
  ShoppingListDocument,
  ParsedShoppingEntry,
  ShoppingItem,
} from "../types";

interface ShoppingListDetailViewProps {
  list: ShoppingListDocument;
  isSaving: boolean;
  onBack: () => void;
  onToggleComplete: (list: ShoppingListDocument) => Promise<boolean>;
  onDuplicate: (list: ShoppingListDocument) => void;
  onDelete: (id: string) => void;
  onAddItem: (id: string, entries: ParsedShoppingEntry[]) => Promise<boolean>;
  onRename: (id: string, title: string) => Promise<boolean>;
  onEditItem: (
    id: string,
    itemId: string,
    entry: ParsedShoppingEntry,
  ) => Promise<boolean>;
  onToggleItem: (id: string, itemId: string, purchased: boolean) => void;
  onDeleteItem: (id: string, itemId: string) => void;
  onClearPurchased: (id: string) => void;
  suggestions: string[];
}

export default function ShoppingListDetailView({
  list,
  isSaving,
  onBack,
  onToggleComplete,
  onDuplicate,
  onDelete,
  onAddItem,
  onRename,
  onEditItem,
  onToggleItem,
  onDeleteItem,
  onClearPurchased,
  suggestions,
}: ShoppingListDetailViewProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [editing, setEditing] = useState<ShoppingItem | "title">();
  const [confirm, setConfirm] = useState<"clear" | "finish" | ShoppingItem>();
  const [finishing, setFinishing] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  const {
    _id: id,
    payload: { title, items, is_completed: done, notes },
  } = list;
  const { remainingItems, purchasedItems } = partitionItems(items);
  const complete = items.length > 0 && !remainingItems.length;
  const percent = items.length
    ? Math.round((purchasedItems.length * 100) / items.length)
    : 0;
  const actions = {
    onToggle: (item: ShoppingItem) =>
      onToggleItem(id, item.id, !item.purchased),
    onEdit: setEditing,
    onDelete: setConfirm,
  };
  async function finish() {
    setFinishing(true);
    await onToggleComplete(list);
    setFinishing(false);
  }
  const picks = suggestions.length
    ? suggestions
    : ["Milk", "Eggs", "Bread", "Rice", "Apples", "Tomatoes"].filter(
        (name) =>
          !items.some((i) => i.name.toLowerCase() === name.toLowerCase()),
      );
  return (
    <>
      <div className="flex items-center justify-between">
        <button
          onClick={onBack}
          aria-label="Back to shopping lists"
          className="flex min-h-11 items-center gap-2 text-sm font-medium text-zinc-300 hover:text-zinc-50"
        >
          <ArrowLeft aria-hidden className="size-4" />
          All lists
        </button>
        <div className="flex items-center gap-1">
          <button
            disabled={finishing || isSaving}
            onClick={() =>
              !done && remainingItems.length
                ? setConfirm("finish")
                : void finish()
            }
            className="flex min-h-11 items-center gap-2 rounded-xl bg-zinc-50 px-3 text-sm font-semibold text-zinc-950 hover:bg-zinc-200"
          >
            {done ? (
              <RotateCcw className="size-4" aria-hidden />
            ) : (
              <CircleCheck className="size-4" aria-hidden />
            )}
            {done ? "Restore" : "Finish trip"}
          </button>
          <ListActions
            list={list}
            isSaving={isSaving || finishing}
            onDuplicate={onDuplicate}
            onDelete={onDelete}
          />
        </div>
      </div>
      <header className="relative isolate overflow-hidden rounded-3xl border border-accent/15 bg-linear-to-br from-accent/10 to-accent/25 p-5 @lg:p-7">
        <div
          aria-hidden
          className="absolute inset-y-0 right-0 -z-10 hidden w-[38%] bg-[url('/shopping-list/market.svg')] bg-contain bg-right-bottom bg-no-repeat [mask-image:linear-gradient(to_right,transparent,black_26%)] @2xl:block"
        />
        <div className="@2xl:w-[60%]">
          <div className="flex items-center gap-2">
            <h1
              tabIndex={-1}
              ref={heading}
              className="text-2xl font-bold text-zinc-50 outline-none @lg:text-3xl"
            >
              {title}
            </h1>
            <button
              aria-label="Rename list"
              onClick={() => setEditing("title")}
              className="grid size-11 shrink-0 place-items-center rounded-xl text-zinc-300 hover:bg-zinc-50/10"
            >
              <Pencil className="size-4" aria-hidden />
            </button>
          </div>
          {notes && (
            <p className="mt-1 whitespace-pre-wrap text-sm text-zinc-300">
              {notes}
            </p>
          )}
          <div
            className="mt-3 flex flex-wrap justify-between gap-2 text-sm font-medium tabular-nums text-zinc-300"
            role="status"
          >
            <span>
              {done
                ? "Trip completed"
                : complete
                  ? "Everything picked up"
                  : items.length
                    ? `${remainingItems.length} left to buy`
                    : "Add items to get started"}
            </span>
            {!!items.length && (
              <span>
                {purchasedItems.length} of {items.length} purchased
              </span>
            )}
          </div>
          {!!items.length && (
            <div className="mt-2 h-2 rounded-full bg-zinc-50/10">
              <div
                className="h-full rounded-full bg-accent motion-safe:transition-[width]"
                style={{ width: `${percent}%` }}
              />
            </div>
          )}
        </div>
      </header>
      {!done && (
        <QuickAdd
          onAdd={(entries) => onAddItem(id, entries)}
          picks={picks}
          frequent={!!suggestions.length}
        />
      )}
      <div
        className={cn(
          "grid items-start gap-4",
          remainingItems.length > 0 && "@3xl:grid-cols-[1.4fr_1fr]",
        )}
      >
        {remainingItems.length > 0 ? (
          <ItemSection items={remainingItems} {...actions} />
        ) : !items.length ? (
          <div className="surface flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-zinc-400">
            <ShoppingBasket className="mb-1 size-7 text-accent" aria-hidden />
            <p className="text-base font-semibold text-zinc-100">
              No items yet
            </p>
            {done
              ? "Restore this list to add items."
              : "Try “Milk 2 L” or paste a list with one item per line."}
          </div>
        ) : null}
        {remainingItems.length > 0 && !purchasedItems.length && (
          <div className="surface hidden p-6 text-center @3xl:block">
            <CircleCheck
              aria-hidden
              className="mx-auto mb-2 size-6 text-zinc-400"
            />
            <h2 className="font-semibold">Purchased</h2>
            <p className="mt-1 text-sm text-zinc-400">
              Check off items to move them here.
            </p>
          </div>
        )}
        {purchasedItems.length > 0 && (
          <ItemSection
            items={purchasedItems}
            purchased
            collapsed={collapsed}
            onCollapse={() => setCollapsed(!collapsed)}
            onClear={() => setConfirm("clear")}
            {...actions}
          />
        )}
      </div>
      {editing && (
        <ShoppingEditor
          title={title}
          item={editing === "title" ? undefined : editing}
          onSave={(entry) =>
            editing === "title"
              ? onRename(id, entry.name)
              : onEditItem(id, editing.id, entry)
          }
          onClose={() => setEditing(undefined)}
        />
      )}
      <ConfirmDialog
        isOpen={!!confirm}
        title={
          confirm === "finish"
            ? "Finish this trip?"
            : confirm === "clear"
              ? "Clear purchased items?"
              : "Remove item?"
        }
        description={
          confirm === "finish"
            ? `${remainingItems.length} still to buy. You can restore the list later without losing any items.`
            : confirm === "clear"
              ? "This removes all purchased items from this list, including future copies."
              : `Remove ${confirm?.name} from this list?`
        }
        variant={confirm === "finish" ? "warning" : "danger"}
        confirmLabel={
          confirm === "finish"
            ? "Finish trip"
            : confirm === "clear"
              ? "Clear"
              : "Remove"
        }
        onClose={() => setConfirm(undefined)}
        onConfirm={() => {
          if (confirm === "finish") void finish();
          else if (confirm === "clear") onClearPurchased(id);
          else if (confirm) onDeleteItem(id, confirm.id);
        }}
      />
    </>
  );
}

function QuickAdd({
  onAdd,
  picks,
  frequent,
}: {
  onAdd: (entries: ParsedShoppingEntry[]) => Promise<boolean>;
  picks: string[];
  frequent: boolean;
}) {
  const [text, setText] = useState("");

  const input = useRef<HTMLTextAreaElement>(null);
  const entries = parseShoppingLines(text);
  const error = entries.map(validateShoppingEntry).find(Boolean);
  const first = entries[0];
  return (
    <div>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!entries.length || error) return;
          input.current?.focus();
          setText("");
          if (!(await onAdd(entries))) {
            setText((current) => (current ? current + "\n" + text : text));
          }
        }}
      >
        <div className="surface flex items-start gap-2 p-2 focus-within:ring-2 focus-within:ring-accent">
          <textarea
            ref={input}
            rows={Math.min(6, text.split("\n").length)}
            aria-label="Add item to shopping list"
            placeholder="Add items…"
            className="min-h-11 min-w-0 flex-1 resize-none field-sizing-content max-h-44 px-2 py-2.5 text-base leading-6 text-zinc-50 placeholder:text-zinc-500 focus-visible:outline-none!"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <button
            disabled={!entries.length || !!error}
            className="flex min-h-11 items-center gap-1 rounded-xl bg-zinc-50 px-4 text-sm font-semibold text-zinc-950 disabled:opacity-50"
          >
            <Plus className="size-4" aria-hidden />
            {entries.length > 1 ? `Add ${entries.length}` : "Add"}
          </button>
        </div>
        {error ? (
          <p role="alert" className="mt-2 text-sm text-danger">
            {error}
          </p>
        ) : (
          first && (
            <p className="mt-2 text-sm text-zinc-300" role="status">
              {first.name} {first.quantity} {first.unit}
              {entries.length > 1 && ` and ${entries.length - 1} more`}
            </p>
          )
        )}
      </form>
      {!!picks.length && (
        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span className="mr-1 text-zinc-400">
            {frequent ? "Buy again" : "Quick picks"}
          </span>
          {picks.map((name) => (
            <button
              key={name}
              onClick={() => void onAdd([{ name }])}
              className="flex min-h-11 items-center gap-1 rounded-full border border-zinc-800 bg-(--surface) px-3 text-zinc-200 hover:border-accent"
            >
              <Plus aria-hidden className="size-3.5 shrink-0" />
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
