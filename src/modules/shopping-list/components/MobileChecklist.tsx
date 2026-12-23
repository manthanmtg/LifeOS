"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  CheckCheck,
  Plus,
  Search,
  ShoppingBasket,
  Undo2,
  X,
} from "lucide-react";
import Dialog from "@/components/ui/Dialog";
import { cn } from "@/lib/utils";
import { ItemRows } from "./ItemSection";
import type { ShoppingItem } from "../types";

// Match the breakpoint where the shell switches to a fixed mobile header.
const mobileQuery = "(width < 64rem)";
function subscribe(listener: () => void) {
  const media = window.matchMedia(mobileQuery);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}
export function useMobileLayout() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(mobileQuery).matches,
    () => false,
  );
}

interface Props {
  remaining: ShoppingItem[];
  purchased: ShoppingItem[];
  done: boolean;
  onToggle: (item: ShoppingItem) => void;
  onEdit: (item: ShoppingItem) => void;
  onClear: () => void;
  children: ReactNode;
}

export default function MobileChecklist({
  remaining,
  purchased,
  done,
  onToggle,
  onEdit,
  onClear,
  children,
}: Props) {
  const [inCart, setInCart] = useState(done && purchased.length > 0);
  const [adding, setAdding] = useState(false);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [last, setLast] = useState<ShoppingItem>();

  const checklist = useRef<HTMLDivElement>(null);
  const total = remaining.length + purchased.length;
  const filter = total ? query.trim().toLowerCase() : "";
  const matches = (items: ShoppingItem[]) =>
    filter
      ? items.filter((item) => item.name.toLowerCase().includes(filter))
      : items;
  const toBuy = matches(remaining);
  const bought = matches(purchased);
  const visible = inCart ? bought : toBuy;
  const undoItem =
    !done &&
    last &&
    (last.purchased ? remaining : purchased).find(
      (item) => item.id === last.id,
    );
  const allBought = total > 0 && !remaining.length && !done;

  // Mobile keyboards can shrink the visual viewport without resizing the page.
  useEffect(() => {
    const viewport = window.visualViewport;
    const root = checklist.current;
    if (!adding || !viewport || !root) return;
    function positionSheet() {
      if (!viewport || !root) return;
      const bottom = Math.max(
        0,
        window.innerHeight - viewport.height - viewport.offsetTop,
      );
      root.style.setProperty("--sheet-inset", bottom + "px");
      root.style.setProperty("--sheet-height", viewport.height * 0.9 + "px");
    }
    positionSheet();
    viewport.addEventListener("resize", positionSheet);
    viewport.addEventListener("scroll", positionSheet);
    return () => {
      viewport.removeEventListener("resize", positionSheet);
      viewport.removeEventListener("scroll", positionSheet);
    };
  }, [adding]);

  function showFirst() {
    const bar = checklist.current;
    if (bar && bar.getBoundingClientRect().top < 0) {
      // Sticky position obscures the original offset. Scroll to the section
      // that contains the bar so filtering never leaves results offscreen.
      bar.scrollIntoView?.({ block: "start" });
    }
  }
  function toggle(item: ShoppingItem) {
    setLast(item);
    onToggle(item);
  }
  function closeSearch() {
    setQuery("");
    setSearching(false);
    showFirst();
  }
  return (
    <div
      ref={checklist}
      className="scroll-mt-[calc(3rem+env(safe-area-inset-top))] pb-[calc(4rem+env(safe-area-inset-bottom))]"
    >
      {total > 0 && (
        <div className="sticky top-[calc(3rem+env(safe-area-inset-top))] z-20 -mx-1 bg-zinc-950 px-1 py-2.5">
          <div className="flex items-center gap-2">
            <div
              role="group"
              aria-label="Show items"
              className="flex min-w-0 flex-1 rounded-2xl bg-zinc-800/60 p-1"
            >
              {[false, true].map((cart) => (
                <button
                  key={String(cart)}
                  aria-pressed={cart === inCart}
                  onClick={() => {
                    setInCart(cart);
                    showFirst();
                  }}
                  className={cn(
                    "flex min-h-11 min-w-0 flex-1 @max-xs:text-xs flex-wrap items-center justify-center gap-1.5 rounded-xl px-1 text-sm font-semibold",
                    cart === inCart
                      ? "bg-(--surface) text-zinc-50 shadow-sm"
                      : "text-zinc-400",
                  )}
                >
                  {cart ? "Purchased" : "To buy"}{" "}
                  <span
                    className={cn(
                      "rounded-lg px-1.5 py-0.5 text-xs tabular-nums",
                      cart === inCart &&
                        (cart ? "bg-success/15" : "bg-accent/15"),
                    )}
                  >
                    {cart ? bought.length : toBuy.length}
                  </span>
                </button>
              ))}
            </div>
            <button
              aria-label={searching ? "Close item search" : "Find item"}
              aria-expanded={searching}
              className="surface grid size-12 shrink-0 place-items-center text-zinc-200"
              onClick={() => {
                if (searching) closeSearch();
                else {
                  setSearching(true);
                  showFirst();
                }
              }}
            >
              {searching ? (
                <X className="size-5" aria-hidden />
              ) : (
                <Search className="size-5" aria-hidden />
              )}
            </button>
          </div>
          {searching && (
            <input
              type="search"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Escape") closeSearch();
              }}
              value={query}
              aria-label="Find item in list"
              placeholder="Find item in list"
              onChange={(e) => {
                setQuery(e.target.value);
                showFirst();
              }}
              className="surface mt-2 min-h-12 w-full px-4 text-base"
            />
          )}
        </div>
      )}

      {visible.length ? (
        <section className="surface">
          <ItemRows
            items={visible}
            purchased={inCart}
            onToggle={toggle}
            onEdit={onEdit}
          />
          {inCart && !filter && (
            <button
              onClick={onClear}
              className="min-h-12 w-full border-t border-zinc-800 text-sm font-medium text-zinc-400"
            >
              Clear purchased items
            </button>
          )}
        </section>
      ) : (
        <div className="surface flex flex-col items-center gap-2 px-4 py-9 text-center text-sm text-zinc-400">
          {filter && total > 0 ? (
            <>
              <Search className="size-6" aria-hidden />
              <p>No matches in {inCart ? "Purchased" : "To buy"}</p>
              <button
                onClick={closeSearch}
                className="min-h-11 font-medium underline"
              >
                Clear search
              </button>
            </>
          ) : !total ? (
            <>
              <ShoppingBasket className="size-8 text-accent" aria-hidden />
              <h2 className="text-lg font-semibold text-zinc-100">
                No items yet
              </h2>
              <p>
                {done
                  ? "Restore this list to add items."
                  : "Use Add items to type or paste your list."}
              </p>
            </>
          ) : inCart ? (
            <>
              <ShoppingBasket className="size-8 text-accent" aria-hidden />
              <p>Tap an item in To buy to move it here.</p>
            </>
          ) : (
            <>
              <CheckCheck className="size-9 text-success" aria-hidden />
              <h2 className="text-lg font-semibold text-zinc-100">
                Everything picked up
              </h2>
              <button
                className="min-h-12 px-3 font-semibold underline"
                onClick={() => setInCart(true)}
              >
                Review purchases
              </button>
            </>
          )}
        </div>
      )}

      {!done && (
        <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-zinc-800 bg-(--surface) pt-3 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pb-[max(.75rem,env(safe-area-inset-bottom))]">
          {undoItem ? (
            <button
              className="flex min-h-12 min-w-0 items-center gap-2 rounded-xl px-1 text-left"
              onClick={() => {
                onToggle(undoItem);
                setLast(undefined);
              }}
            >
              <Undo2 aria-hidden className="size-5 shrink-0" />
              <span className="min-w-0 text-sm font-semibold">
                Undo{" "}
                <span className="block truncate text-xs font-normal text-zinc-400">
                  {undoItem.name}
                </span>
              </span>
            </button>
          ) : (
            <span className="flex items-center gap-2 text-sm font-semibold tabular-nums">
              <ShoppingBasket
                className="size-5 shrink-0 text-accent"
                aria-hidden
              />
              {allBought
                ? "All picked up"
                : total
                  ? `${remaining.length} left`
                  : "New list"}
            </span>
          )}
          <button
            className="flex min-h-12 items-center justify-center gap-1.5 rounded-2xl bg-zinc-50 px-5 @max-xs:px-3 font-semibold text-zinc-950"
            onClick={() => {
              if (searching) closeSearch();
              setInCart(false);
              setAdding(true);
            }}
          >
            <Plus className="size-5" aria-hidden />
            Add items
          </button>
        </div>
      )}
      <Dialog
        isOpen={adding && !done}
        onClose={() => setAdding(false)}
        aria-label="Add items"
        containerClassName="items-end bottom-[var(--sheet-inset,0px)] px-0 pb-0! pl-[env(safe-area-inset-left)]! pr-[env(safe-area-inset-right)]!"
        className="max-h-[var(--sheet-height,85dvh)] max-w-2xl overflow-y-auto rounded-b-none px-4 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Add items</h2>
          <button
            className="min-h-11 px-3 font-semibold text-zinc-200"
            onClick={() => setAdding(false)}
          >
            Done
          </button>
        </div>
        {children}
      </Dialog>
    </div>
  );
}
