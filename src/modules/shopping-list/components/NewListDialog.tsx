"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { ArrowLeft, Check, X } from "lucide-react";
import Dialog from "@/components/ui/Dialog";
import { cn } from "@/lib/utils";

const templates = [
  {
    title: "Weekly groceries",
    art: "groceries",
    style: "bg-success/12 border-success/20 hover:border-success/60",
    items: [
      "Milk",
      "Eggs",
      "Bread",
      "Rice",
      "Tomatoes",
      "Onions",
      "Apples",
      "Yogurt",
    ],
  },
  {
    title: "Household",
    art: "household",
    style: "bg-accent/12 border-accent/20 hover:border-accent/60",
    items: [
      "Laundry detergent",
      "Dish soap",
      "Sponges",
      "Floor cleaner",
      "Bin bags",
      "Paper towels",
    ],
  },
  {
    title: "Personal care",
    art: "care",
    style: "bg-danger/10 border-danger/15 hover:border-danger/50",
    items: ["Shampoo", "Conditioner", "Toothpaste", "Body wash", "Deodorant"],
  },
  {
    title: "Movie night",
    art: "cinema",
    style: "bg-warning/14 border-warning/20 hover:border-warning/60",
    items: ["Popcorn", "Chips", "Salsa", "Chocolate", "Soda", "Ice cream"],
  },
];

export default function NewListDialog({
  onCreateList,
  isSaving,
  onClose,
}: {
  onCreateList: (title: string, items?: string[]) => Promise<boolean>;
  isSaving: boolean;
  onClose: () => void;
}) {
  const [template, setTemplate] = useState<(typeof templates)[number]>();
  const [title, setTitle] = useState<string>();
  const heading = useRef<HTMLHeadingElement>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const displayTitle = title ?? template?.title ?? "";
  const name = displayTitle.trim();
  return (
    <Dialog
      isOpen
      onClose={() => {
        if (!isSaving) onClose();
      }}
      aria-labelledby="new-list-heading"
      containerClassName="m-0! max-sm:items-end max-sm:pb-0! max-sm:pl-[env(safe-area-inset-left)]! max-sm:pr-[env(safe-area-inset-right)]!"
      className="@container max-w-md max-sm:rounded-b-none"
    >
      <form
        className="flex max-h-[90dvh] flex-col"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name || isSaving || (template && !selected.length)) return;
          const items = template?.items.filter((item) =>
            selected.includes(item),
          );
          if (await onCreateList(name, items)) onClose();
        }}
      >
        <div className="flex shrink-0 items-center gap-1 border-b border-zinc-800 px-4 py-2">
          {template && (
            <button
              type="button"
              aria-label="Back to new list"
              disabled={isSaving}
              onClick={() => {
                heading.current?.focus();
                setTemplate(undefined);
              }}
              className="-ml-2 grid size-11 place-items-center rounded-xl hover:bg-zinc-800"
            >
              <ArrowLeft className="size-5" aria-hidden />
            </button>
          )}
          <h2
            ref={heading}
            tabIndex={-1}
            className="flex-1 text-lg font-semibold text-zinc-50 outline-none"
            id="new-list-heading"
          >
            {template ? "Customize template" : "New list"}
          </h2>
          <button
            type="button"
            aria-label="Close new list"
            disabled={isSaving}
            onClick={onClose}
            className="grid size-11 place-items-center rounded-xl text-zinc-400 hover:bg-zinc-800"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain p-5">
          <label className="block text-sm font-medium text-zinc-300">
            List name
            <input
              required
              maxLength={200}
              placeholder="e.g. Weekend groceries"
              disabled={isSaving}
              value={displayTitle}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-2 block min-h-12 w-full rounded-xl border border-zinc-700 bg-(--surface) px-3 text-base text-zinc-50"
            />
          </label>
          {template ? (
            <fieldset disabled={isSaving} className="mt-5">
              <legend className="mb-2 text-sm text-zinc-400">
                Choose what to include ({selected.length} of{" "}
                {template.items.length})
              </legend>
              <div className="divide-y divide-zinc-800">
                {template.items.map((item) => (
                  <label
                    key={item}
                    className="flex min-h-11 cursor-pointer items-center gap-3 text-sm"
                  >
                    <input
                      type="checkbox"
                      className="size-5 accent-accent"
                      checked={selected.includes(item)}
                      onChange={(e) =>
                        setSelected(
                          e.target.checked
                            ? [...selected, item]
                            : selected.filter((i) => i !== item),
                        )
                      }
                    />
                    {item}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : (
            <div className="mt-5">
              <h3 className="mb-2 text-sm font-medium text-zinc-300">
                Start from a template{" "}
                <span className="font-normal text-zinc-400">(optional)</span>
              </h3>
              <div className="grid grid-cols-2 gap-2 @max-[19rem]:grid-cols-1">
                {templates.map((t) => (
                  <button
                    type="button"
                    key={t.title}
                    disabled={isSaving}
                    onClick={() => {
                      setTemplate(t);
                      if (!name) setTitle(undefined);
                      heading.current?.focus();
                      setSelected(t.items);
                    }}
                    className={cn(
                      "group flex min-h-24 flex-col justify-between gap-1 rounded-2xl border p-3 text-left text-sm font-semibold text-zinc-50 transition-colors",
                      t.style,
                    )}
                  >
                    {t.title}
                    <span className="flex w-full items-end justify-between gap-1 text-xs font-normal text-zinc-400">
                      {t.items.length} items
                      <Image
                        src={`/shopping-list/${t.art}.svg`}
                        width={52}
                        height={48}
                        alt=""
                        className="w-12 motion-safe:transition-transform motion-safe:group-hover:-rotate-6"
                      />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="shrink-0 border-t border-zinc-800 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button
            disabled={isSaving || !name || (!!template && !selected.length)}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-zinc-50 px-4 text-sm font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-50"
          >
            <Check className="size-4" aria-hidden />
            {isSaving ? "Creating…" : "Create list"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
