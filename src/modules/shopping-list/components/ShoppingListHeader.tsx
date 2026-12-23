"use client";

import Image from "next/image";
import { Plus } from "lucide-react";
import NewListDialog from "./NewListDialog";
import { cn } from "@/lib/utils";
import { useState } from "react";

export default function ShoppingListHeader({
  onCreateList,
  isSaving,
  disabled,
  remaining,
  active,
}: {
  onCreateList: (title: string, items?: string[]) => Promise<boolean>;
  isSaving: boolean;
  disabled: boolean;
  remaining: number;
  active: number;
}) {
  const compact = active > 0;
  const [creating, setCreating] = useState(false);
  return (
    <>
      <header
        className={cn(
          "relative isolate overflow-hidden rounded-3xl border border-accent/15 bg-linear-to-br from-accent/10 via-accent/15 to-accent/30 p-5 @xl:p-8 @4xl:px-10 @4xl:py-10",
          compact && "max-lg:p-4 max-lg:rounded-2xl",
        )}
      >
        <Image
          src="/shopping-list/market.svg"
          alt=""
          width={520}
          height={250}
          priority
          className={cn(
            "pointer-events-none @max-[17rem]:hidden absolute right-0 top-3 -z-10 w-[53%] max-h-24 @xl:max-h-none max-w-none [mask-image:linear-gradient(to_bottom,black_86%,transparent)] @sm:w-48 @xl:top-auto @xl:bottom-0 @xl:w-[48%] @xl:[mask-image:linear-gradient(to_right,transparent,black_24%)] @4xl:w-auto @4xl:h-full @4xl:max-w-[48%] @4xl:object-contain @4xl:object-bottom",
            compact && "max-lg:hidden",
          )}
        />
        <div
          className={cn(
            "flex flex-col items-start",
            compact &&
              "max-lg:flex-row max-lg:flex-wrap max-lg:items-center max-lg:justify-between max-lg:gap-2",
          )}
        >
          <h1
            className={cn(
              "max-w-[55%] @max-[17rem]:max-w-full @max-[17rem]:min-h-0 min-h-20 @xl:min-h-0 text-3xl leading-tight font-bold text-zinc-50 @sm:text-4xl @4xl:text-[2.65rem]",
              compact &&
                "max-lg:min-w-0 max-lg:flex-1 max-lg:max-w-full max-lg:min-h-0 max-lg:text-2xl",
            )}
          >
            Shopping lists
          </h1>
          <p
            className={cn(
              "mt-2 text-sm text-zinc-300 @xl:max-w-[51%] @4xl:text-base",
              compact && "max-lg:order-last max-lg:basis-full",
            )}
          >
            {active
              ? `${remaining} ${remaining === 1 ? "item" : "items"} left to buy ${active === 1 ? "on your list" : `across ${active} active lists`}.`
              : "Plan your next trip and check off items as you shop."}
          </p>
          <button
            type="button"
            aria-haspopup="dialog"
            disabled={disabled || isSaving}
            onClick={() => setCreating(true)}
            className={cn(
              "flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-zinc-50 px-5 text-sm font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-60",
              compact ? "mt-5 max-lg:mt-0 max-lg:size-11 max-lg:px-0" : "mt-4",
            )}
          >
            <Plus aria-hidden className="size-5" />
            <span className={compact ? "max-lg:sr-only" : undefined}>
              New list
            </span>
          </button>
        </div>
      </header>
      {creating && (
        <NewListDialog
          isSaving={isSaving}
          onClose={() => setCreating(false)}
          onCreateList={onCreateList}
        />
      )}
    </>
  );
}
