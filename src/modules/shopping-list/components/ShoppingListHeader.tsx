"use client";

import Image from "next/image";
import { ListPlus, Plus } from "lucide-react";
import { useState } from "react";

export default function ShoppingListHeader({
  onCreateList,
  isSaving,
  disabled,
  remaining,
  active,
}: {
  onCreateList: (title: string) => Promise<boolean>;
  isSaving: boolean;
  disabled: boolean;
  remaining: number;
  active: number;
}) {
  const [title, setTitle] = useState("");
  return (
    <header className="relative isolate overflow-hidden rounded-3xl border border-accent/15 bg-linear-to-br from-accent/10 via-accent/15 to-accent/30 p-5 @xl:p-8 @4xl:px-10 @4xl:py-10">
      <Image
        src="/shopping-list/market.svg"
        alt=""
        width={520}
        height={250}
        priority
        className="pointer-events-none @max-[17rem]:hidden absolute right-0 top-3 -z-10 w-[53%] max-h-24 @xl:max-h-none max-w-none [mask-image:linear-gradient(to_bottom,black_86%,transparent)] @sm:w-48 @xl:top-auto @xl:bottom-0 @xl:w-[48%] @xl:[mask-image:linear-gradient(to_right,transparent,black_24%)] @4xl:w-auto @4xl:h-full @4xl:max-w-[48%] @4xl:object-contain @4xl:object-bottom"
      />
      <h1 className="max-w-[55%] @max-[17rem]:max-w-full @max-[17rem]:min-h-0 min-h-20 @xl:min-h-0 text-3xl leading-tight font-bold text-zinc-50 @sm:text-4xl @4xl:text-[2.65rem]">
        Shopping lists
      </h1>
      <p className="mt-2 text-sm text-zinc-300 @xl:max-w-[51%] @4xl:text-base">
        {active
          ? `${remaining} ${remaining === 1 ? "item" : "items"} left to buy ${active === 1 ? "on your list" : `across ${active} active lists`}.`
          : "Plan your next trip and check off items as you shop."}
      </p>
      <form
        className="mt-6 flex max-w-lg flex-wrap items-center gap-1 rounded-2xl border border-zinc-50/10 bg-(--surface) p-1.5 shadow-sm @xl:w-[55%] focus-within:ring-2 focus-within:ring-accent/60"
        onSubmit={async (e) => {
          e.preventDefault();
          if (title.trim() && (await onCreateList(title))) setTitle("");
        }}
      >
        <label className="flex min-h-11 min-w-24 flex-1 items-center gap-2.5 px-2 @sm:px-3">
          <ListPlus
            className="hidden size-5 shrink-0 text-zinc-400 @sm:block"
            aria-hidden
          />
          <input
            id="shopping-list-name"
            aria-label="Create a new shopping list"
            required
            maxLength={200}
            pattern=".*\S.*"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={isSaving || disabled}
            placeholder="New list name"
            className="min-w-0 w-full text-base text-zinc-50 placeholder:text-zinc-500 focus-visible:outline-none! @xl:text-sm"
          />
        </label>
        <button
          type="submit"
          disabled={isSaving || disabled}
          className="flex min-h-11 @max-xs:w-full items-center justify-center gap-1.5 rounded-xl bg-zinc-50 px-3 text-sm font-semibold text-zinc-950 transition-colors hover:bg-zinc-200 disabled:opacity-60 @sm:px-5"
        >
          <Plus className="size-4" aria-hidden />{" "}
          {isSaving ? "Creating…" : "Create list"}
        </button>
      </form>
    </header>
  );
}
