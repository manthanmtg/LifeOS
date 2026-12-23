"use client";

import { useRef, useState, type Dispatch, type SetStateAction } from "react";
import { Plus } from "lucide-react";
import { parseShoppingLines, validateShoppingEntry } from "../helpers";
import type { ParsedShoppingEntry } from "../types";

export default function QuickAdd({
  text,
  setText,
  onAdd,
  picks,
  frequent,
  inSheet = false,
}: {
  text: string;
  setText: Dispatch<SetStateAction<string>>;
  onAdd: (entries: ParsedShoppingEntry[]) => Promise<boolean>;
  picks: string[];
  frequent: boolean;
  inSheet?: boolean;
}) {
  const [feedback, setFeedback] = useState("");
  async function submit(entries: ParsedShoppingEntry[]) {
    const ok = await onAdd(entries);
    if (ok && inSheet)
      setFeedback(
        entries.length === 1
          ? `Added ${entries[0].name}`
          : `Added ${entries.length} items`,
      );
    return ok;
  }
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
          if (!(await submit(entries))) {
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
      {inSheet && (
        <p role="status" className="mt-2 text-sm text-zinc-400">
          {feedback || "Try Milk 2 L or paste one item per line."}
        </p>
      )}
      {!!picks.length && (
        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span className="mr-1 text-zinc-400">
            {frequent ? "Buy again" : "Quick picks"}
          </span>
          {picks.map((name) => (
            <button
              key={name}
              onClick={() => void submit([{ name }])}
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
