"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronDown, Plus, Search } from "lucide-react";
import {
  normalizeDisplayName,
  normalizeName,
} from "@/lib/expense-spaces/validation";
import { useBulkMenuPosition } from "./useBulkMenuPosition";
import { cn } from "@/lib/utils";
import type { ExpenseSpaceSubcategory } from "../types";

interface Props {
  label: string;
  value: string;
  original: string;
  options: ExpenseSpaceSubcategory[];
  parent?: string;
  className: string;
  onSelect: (id: string) => void;
  onCreate: (name: string) => string;
}

export default function BulkCategoryPicker(props: Props) {
  const { label, value, options, className, onSelect, parent } = props;
  const [search, setSearch] = useState<string | null>(null);
  const valueId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const selected = options.find((item) => item.id === value);
  const title = selected?.name ?? (parent ? "None" : "Choose category");
  const open = search !== null;

  function close() {
    setSearch(null);
    trigger.current?.focus({ preventScroll: true });
  }

  return (
    <div
      className="relative min-w-0"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setSearch(null);
      }}
    >
      <button
        ref={trigger}
        type="button"
        title={title}
        aria-label={label}
        aria-describedby={valueId}
        aria-expanded={open}
        aria-haspopup="listbox"
        className={cn(
          className,
          "flex items-center gap-1 max-lg:border-zinc-800 aria-expanded:border-accent aria-expanded:bg-zinc-950",
        )}
        onClick={() => setSearch(open ? null : "")}
        onKeyDown={(event) => {
          if (
            event.key === "ArrowDown" ||
            (event.key.length === 1 &&
              event.key !== " " &&
              !event.metaKey &&
              !event.ctrlKey &&
              !event.altKey)
          ) {
            event.preventDefault();
            setSearch(event.key === "ArrowDown" ? "" : event.key);
          }
        }}
      >
        <span
          id={valueId}
          className={cn("truncate", !value && "text-zinc-400")}
        >
          {title}
        </span>
        <ChevronDown
          size={15}
          className={cn(
            "ml-auto shrink-0 text-zinc-400",
            open && "rotate-180 text-accent",
          )}
        />
      </button>
      {open && (
        <Options
          {...props}
          initialSearch={search}
          onCancel={close}
          onSelect={(id) => {
            if (id !== value) onSelect(id);
            close();
          }}
        />
      )}
    </div>
  );
}

function Options({
  label,
  value,
  original,
  options,
  parent,
  initialSearch,
  onSelect,
  onCreate,
  onCancel,
}: Props & { initialSearch: string; onCancel: () => void }) {
  const menu = useBulkMenuPosition(true);
  const listId = useId();
  const [search, setSearch] = useState(initialSearch);
  const [highlight, setHighlight] = useState<number | null>(null);
  const name = normalizeDisplayName(search);
  const query = normalizeName(name);
  const kind = parent ? "subcategory" : "category";
  const duplicate = options.find((item) => normalizeName(item.name) === query);
  const matches = options.filter(
    (item) =>
      (item.is_active || item.id === original) &&
      normalizeName(item.name).includes(query),
  );
  if (parent && !query)
    matches.unshift({ id: "", name: "None", is_active: true });
  const canCreate = !!name && !duplicate && options.length < 100;
  const count = matches.length + Number(canCreate);
  const preferred = matches.findIndex((item) =>
    query ? item === duplicate : item.id === value,
  );
  const active = highlight ?? Math.max(0, preferred);

  function select(index: number) {
    if (matches[index]) onSelect(matches[index].id);
    else if (canCreate) onSelect(onCreate(name));
  }

  useLayoutEffect(() => {
    menu.current?.querySelector("input")?.focus({ preventScroll: true });
  }, [menu]);

  useLayoutEffect(() => {
    document
      .getElementById(`${listId}-${active}`)
      ?.scrollIntoView?.({ block: "nearest" });
  }, [active, listId, search]);

  return (
    <div
      ref={menu}
      className="fixed z-20 flex w-72 max-w-[calc(100vw-1rem)] flex-col rounded-xl border border-zinc-700 bg-zinc-950 p-1.5 text-sm font-normal text-zinc-100 shadow-xl"
    >
      <div className="flex shrink-0 items-center gap-2 rounded-lg border border-accent/50 bg-zinc-900 px-2">
        <Search size={15} className="shrink-0 text-zinc-400" />
        <input
          role="combobox"
          aria-label={`Search or create ${kind}`}
          aria-expanded="true"
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={count ? `${listId}-${active}` : undefined}
          className="h-10 min-w-0 flex-1 bg-transparent text-base outline-none sm:text-sm"
          placeholder={`Search or create ${kind}`}
          maxLength={80}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setHighlight(null);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Escape" || (e.key === "Tab" && e.shiftKey)) {
              e.stopPropagation();
              e.preventDefault();
              onCancel();
            } else if (e.key === "Enter") {
              e.preventDefault();
              select(active);
            } else if (
              count &&
              (e.key === "ArrowDown" || e.key === "ArrowUp")
            ) {
              e.preventDefault();
              setHighlight(
                (active + (e.key === "ArrowDown" ? 1 : -1) + count) % count,
              );
            }
          }}
        />
      </div>
      {parent && (
        <p className="truncate px-2 pt-2 text-xs text-zinc-400">
          Under {parent}
        </p>
      )}
      <div
        role="listbox"
        aria-label={label}
        id={listId}
        className="mt-1 overflow-y-auto overscroll-contain"
      >
        {Array.from({ length: count }, (_, index) => {
          const item = matches[index];
          return (
            <div
              key={item?.id ?? "create"}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={item?.id === value}
              onMouseDown={(e) => e.preventDefault()}
              onMouseMove={() => setHighlight(index)}
              onClick={() => select(index)}
              className={cn(
                "flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2 py-2 wrap-anywhere",
                active === index && "bg-zinc-800",
                !item && "font-medium text-accent",
              )}
            >
              {item ? (
                <>
                  {item.name}
                  {item.id === value && (
                    <Check size={16} className="ml-auto shrink-0 text-accent" />
                  )}
                </>
              ) : (
                <>
                  <Plus size={16} className="shrink-0" />
                  Create “{name}”
                </>
              )}
            </div>
          );
        })}
      </div>
      {(!count ||
        (duplicate && !duplicate.is_active && duplicate.id !== original)) && (
        <p role="status" className="p-2 text-xs text-zinc-400">
          {duplicate
            ? "That name is archived."
            : options.length >= 100
              ? "Limit of 100 reached."
              : `Type a name to create a ${kind}.`}
        </p>
      )}
    </div>
  );
}
