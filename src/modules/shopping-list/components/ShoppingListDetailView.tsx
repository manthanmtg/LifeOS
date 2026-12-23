"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  CircleCheck,
  Pencil,
  RotateCcw,
  ShoppingBasket,
} from "lucide-react";
import { cn } from "@/lib/utils";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import QuickAdd from "./QuickAdd";
import MobileChecklist, { useMobileLayout } from "./MobileChecklist";
import ItemSection from "./ItemSection";
import ShoppingEditor from "./ShoppingEditor";
import ListActions from "./ListActions";
import { partitionItems } from "../helpers";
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
  const mobile = useMobileLayout();
  const [draft, setDraft] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const [editing, setEditing] = useState<ShoppingItem | "title">();
  const [confirm, setConfirm] = useState<"clear" | "finish" | ShoppingItem>();
  const [finishing, setFinishing] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    const main = heading.current?.closest("main");
    if (main) main.scrollTop = 0;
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
  const quickAdd = (
    <QuickAdd
      text={draft}
      setText={setDraft}
      inSheet={mobile}
      onAdd={(entries) => onAddItem(id, entries)}
      picks={picks}
      frequent={!!suggestions.length}
    />
  );
  return (
    <>
      <div className="flex items-center justify-between max-lg:mb-3">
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
      <header className="relative isolate overflow-hidden rounded-3xl border border-accent/15 bg-linear-to-br from-accent/10 to-accent/25 p-5 @lg:p-7 max-lg:mb-0 max-lg:rounded-2xl max-lg:p-4">
        <div
          aria-hidden
          className="absolute inset-y-0 right-0 -z-10 hidden w-[38%] max-lg:block max-lg:w-[34%] max-lg:bg-right max-lg:[mask-image:radial-gradient(ellipse,black_48%,transparent_74%)] @max-[18rem]:max-lg:hidden bg-[url('/shopping-list/market.svg')] bg-contain bg-right-bottom bg-no-repeat [mask-image:linear-gradient(to_right,transparent,black_26%)] @2xl:block"
        />
        <div className="@2xl:w-[60%] max-lg:w-[71%] @max-[18rem]:max-lg:w-full">
          <div className="flex items-center gap-2">
            <h1
              tabIndex={-1}
              ref={heading}
              className="text-2xl font-bold text-zinc-50 outline-none @lg:text-3xl max-lg:text-xl"
            >
              {title}
            </h1>
            <button
              aria-label="Rename list"
              onClick={() => setEditing("title")}
              className="grid size-11 shrink-0 place-items-center rounded-xl text-zinc-300 hover:bg-zinc-50/10 max-lg:-my-2 max-lg:-ml-2"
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
            className="mt-3 max-lg:mt-1 flex flex-wrap justify-between gap-2 text-sm font-medium tabular-nums text-zinc-300"
            role="status"
          >
            <span
              className={cn(
                mobile && items.length > 0 && !done && !complete && "sr-only",
              )}
            >
              {done
                ? "Trip completed"
                : complete
                  ? "Everything picked up"
                  : items.length
                    ? `${remainingItems.length} left to buy`
                    : "Add items to get started"}
            </span>
            {!!items.length && !(mobile && (complete || done)) && (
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
      {mobile ? (
        <MobileChecklist
          done={done}
          remaining={remainingItems}
          purchased={purchasedItems}
          onClear={() => setConfirm("clear")}
          onToggle={actions.onToggle}
          onEdit={setEditing}
        >
          {quickAdd}
        </MobileChecklist>
      ) : (
        <>
          {!done && quickAdd}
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
                <ShoppingBasket
                  className="mb-1 size-7 text-accent"
                  aria-hidden
                />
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
        </>
      )}
      {editing && (
        <ShoppingEditor
          title={title}
          onRemove={
            mobile && editing !== "title"
              ? () => {
                  setEditing(undefined);
                  setConfirm(editing);
                }
              : undefined
          }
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
