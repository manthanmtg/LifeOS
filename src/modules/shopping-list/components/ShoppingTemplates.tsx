"use client";

import { useState } from "react";
import Image from "next/image";
import { ArrowUpRight, Check, ChevronDown } from "lucide-react";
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

export default function ShoppingTemplates({
  onCreateList,
  isSaving,
  initiallyOpen,
}: {
  onCreateList: (title: string, items: string[]) => Promise<boolean>;
  isSaving: boolean;
  initiallyOpen: boolean;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  const [template, setTemplate] = useState<(typeof templates)[number]>();
  const [title, setTitle] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  function close() {
    if (!isSaving) setTemplate(undefined);
  }
  return (
    <section>
      <h2>
        <button
          type="button"
          className="flex min-h-11 items-center gap-2 text-lg font-semibold tracking-tight text-zinc-50"
          aria-expanded={open}
          aria-controls="shopping-templates"
          onClick={() => setOpen(!open)}
        >
          Start from a template{" "}
          <ChevronDown
            aria-hidden
            className={cn(
              "size-4 text-zinc-400 transition-transform motion-reduce:transition-none",
              open && "rotate-180",
            )}
          />
        </button>
      </h2>
      <div id="shopping-templates" hidden={!open}>
        <div className="mt-2 grid grid-cols-2 @max-[17rem]:grid-cols-1 gap-3 @3xl:grid-cols-4 @4xl:gap-4">
          {templates.map((t) => (
            <button
              type="button"
              key={t.title}
              disabled={isSaving}
              onClick={() => {
                setTemplate(t);
                setTitle(t.title);
                setSelected(t.items);
              }}
              className={cn(
                "group relative flex flex-col items-start overflow-hidden rounded-2xl border p-4 text-left transition-colors @4xl:p-5",
                t.style,
              )}
            >
              <Image
                src={`/shopping-list/${t.art}.svg`}
                width={110}
                height={100}
                alt=""
                className="absolute -right-1 bottom-0 w-[47%] max-w-24 motion-safe:transition-transform motion-safe:group-hover:-rotate-6 motion-safe:group-hover:scale-105 @4xl:right-1 @4xl:bottom-1"
              />
              <span className="relative text-[0.9375rem] font-semibold tracking-tight text-zinc-50 @4xl:text-base">
                {t.title}
              </span>
              <span className="mt-1 text-xs text-zinc-400 @4xl:text-sm">
                {t.items.length} items
              </span>
              <span className="mt-4 grid size-7 place-items-center rounded-full bg-(--surface) text-zinc-200 shadow-xs group-hover:bg-zinc-50 group-hover:text-zinc-950">
                <ArrowUpRight className="size-4" aria-hidden />
              </span>
            </button>
          ))}
        </div>
      </div>
      <Dialog
        isOpen={!!template}
        onClose={close}
        aria-label="Customize template"
        className="max-w-md"
      >
        {template && (
          <form
            className="flex max-h-[85dvh] flex-col"
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await onCreateList(
                  title,
                  template.items.filter((item) => selected.includes(item)),
                )
              )
                setTemplate(undefined);
            }}
          >
            <div className="p-5 pb-3">
              <h2 className="text-xl font-semibold">Customize template</h2>
              <label className="mt-4 block text-sm text-zinc-300">
                List name
                <input
                  required
                  value={title}
                  maxLength={200}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1 block min-h-11 w-full rounded-xl border border-zinc-700 bg-(--surface) px-3 text-base text-zinc-50"
                />
              </label>
              <p className="mt-4 text-sm text-zinc-400">
                Choose what to include ({selected.length} of{" "}
                {template.items.length})
              </p>
            </div>
            <div className="overflow-y-auto border-y border-zinc-800 px-5 py-1">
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
            <div className="flex justify-end gap-3 p-4 text-sm font-semibold">
              <button
                type="button"
                disabled={isSaving}
                onClick={close}
                className="min-h-11 px-3 text-zinc-300"
              >
                Cancel
              </button>
              <button
                disabled={isSaving || !title.trim() || !selected.length}
                className="flex min-h-11 items-center gap-2 rounded-xl bg-zinc-50 px-4 text-zinc-950 disabled:opacity-50"
              >
                <Check className="size-4" aria-hidden />
                {isSaving ? "Creating…" : "Create list"}
              </button>
            </div>
          </form>
        )}
      </Dialog>
    </section>
  );
}
