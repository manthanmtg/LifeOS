"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, ShieldCheck } from "lucide-react";
import { AdminModuleSkeleton } from "@/components/ui/Skeletons";
import { cn } from "@/lib/utils";
import { Collection, reset, Summary } from "./Collection";
import Details from "./Details";
import Editor, { type EditorState } from "./Editor";
import { button, inventory, panel, primary, type Item } from "./inventory";

async function loadItems(signal: AbortSignal) {
  const items = new Map<string, Item>();
  let page = 1;
  while (true) {
    const response = await fetch("/api/warranty?page_size=100&page=" + page, {
      signal,
    });
    const body = await response.json();
    if (!response.ok || !Array.isArray(body.data?.items))
      throw new Error(body.error || "Could not load warranties.");
    for (const item of body.data.items) items.set(item._id, item);
    if (page >= (body.data.totalPages ?? 1)) return Array.from(items.values());
    page++;
  }
}

export default function WarrantyAdminView() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [selected, setSelected] = useState<Item>();
  const [filters, change] = useState(reset);
  const [editor, edit] = useState<EditorState | null>(null);
  const last = useRef<string | null>(null);
  const today = new Date().toLocaleDateString("sv-SE");
  const data = useMemo(() => inventory(items ?? [], today), [items, today]);

  useEffect(() => {
    const controller = new AbortController();
    loadItems(controller.signal)
      .then((list) => {
        if (!controller.signal.aborted) setItems(list);
      })
      .catch((cause) => {
        if (!controller.signal.aborted)
          setError(
            cause instanceof Error
              ? cause.message
              : "Could not load warranties.",
          );
      });
    return () => controller.abort();
  }, [retry]);
  const selectedId = selected?._id;
  useEffect(() => {
    if (selectedId) {
      last.current = selectedId;
      const target = document.getElementById("warranty-title");
      target?.focus({ preventScroll: true });
      target?.scrollIntoView?.({ block: "start" });
    } else if (last.current) {
      const card = document.getElementById("warranty-" + last.current);
      card?.focus({ preventScroll: true });
      card?.scrollIntoView?.({ block: "center" });
      last.current = null;
    }
  }, [selectedId]);
  function saved(item: Item) {
    setItems((list) => [
      item,
      ...(list ?? []).filter((v) => v._id !== item._id),
    ]);
    if (!editor?.item) change(reset);
    setSelected(item);
    edit(null);
  }
  if (error)
    return (
      <div
        role="alert"
        className="text-center [overflow-wrap:anywhere] sm:[overflow-wrap:normal]"
      >
        {error}
        <button
          className={button}
          onClick={() => {
            setError("");
            setRetry((i) => i + 1);
          }}
        >
          Retry
        </button>
      </div>
    );
  if (!items) return <AdminModuleSkeleton />;
  return (
    <section className="@container space-y-5 text-zinc-50 sm:space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Warranty
        </h1>
        <button
          className={primary}
          aria-label="Add warranty item"
          aria-haspopup="dialog"
          onClick={() => edit({ kind: "item" })}
        >
          <Plus className="size-4" />
          Add item
        </button>
      </header>
      {!items.length ? (
        <div
          className={cn(
            panel,
            "flex flex-col items-center gap-3 px-6 py-14 text-center",
          )}
        >
          <div className="grid size-16 place-items-center rounded-2xl bg-(--ink-panel) text-(--ink-chart)">
            <ShieldCheck className="size-8" />
          </div>
          <h2 className="text-xl font-semibold">No warranty items yet</h2>
          <p className="max-w-sm text-sm text-zinc-400">
            Add a device or appliance to track coverage, receipts and repairs.
          </p>
        </div>
      ) : (
        <>
          {!selected && (
            <Summary
              data={data}
              select={(item) => {
                change(reset);
                setSelected(item);
              }}
            />
          )}
          <div
            className={cn(
              selected &&
                "grid items-start gap-4 @4xl:grid-cols-[minmax(17rem,0.85fr)_1.5fr]",
            )}
          >
            <div className={cn(selected && "hidden @4xl:block")}>
              <Collection
                data={data}
                selected={selected}
                filters={filters}
                change={change}
                select={setSelected}
              />
            </div>
            {selected && (
              <Details
                item={selected}
                today={today}
                edit={edit}
                close={() => setSelected(undefined)}
              />
            )}
          </div>
        </>
      )}
      {editor && (
        <Editor
          state={editor}
          today={today}
          saved={saved}
          close={() => edit(null)}
        />
      )}
    </section>
  );
}
