"use client";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  LayoutGrid,
  List,
  Plus,
  Presentation,
  Search,
  X,
  SlidersHorizontal,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useDashboardItem } from "@/hooks/useDashboardItem";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import Dialog from "@/components/ui/Dialog";
import { DeckForm } from "./DeckForm";
import DeckDetails from "./DeckDetails";
import DeckCard from "./DeckCard";
import { SlideViewer } from "./Viewer";
import {
  button,
  primary,
  panel,
  field,
  initialFilters,
  filterDecks,
  fetchDeck,
} from "./library";
import {
  FORMATS,
  FORMAT_LABELS,
  VISIBILITIES,
  VISIBILITY_LABELS,
  type DeckItem,
} from "./types";

function Loading() {
  return (
    <div
      role="status"
      aria-label="Loading decks"
      className="grid gap-4 @2xl:grid-cols-2 @5xl:grid-cols-3"
    >
      {[1, 2, 3].map((i) => (
        <div className={cn(panel, "space-y-4 p-3")} key={i}>
          <SkeletonBlock className="aspect-video w-full rounded-xl" />
          <SkeletonBlock className="h-4 w-2/3" />
          <SkeletonBlock className="h-8 w-1/2" />
        </div>
      ))}
    </div>
  );
}

type Action = { kind: "new" } | { kind: "edit" | "manage"; id: string };
function DeckDialog({
  action,
  folders,
  close,
  remove,
  save,
}: {
  action: Action;
  folders: string[];
  close: () => void;
  remove: (id: string) => void;
  save: (item: DeckItem) => void;
}) {
  const [deck, setDeck] = useState<DeckItem | null>(null);
  const [editing, edit] = useState(action.kind !== "manage");
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (action.kind === "new") return;
    const controller = new AbortController();
    fetchDeck(action.id, controller.signal)
      .then((item) => {
        if (!controller.signal.aborted) setDeck(item);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [action, attempt]);
  if (!deck && action.kind !== "new")
    return (
      <Dialog
        isOpen
        onClose={close}
        aria-label="Open deck"
        className="space-y-3 bg-(--surface) p-5 text-zinc-50"
      >
        {failed ? (
          <p role="alert">
            Couldn’t load this deck.{" "}
            <button
              type="button"
              className={button}
              onClick={() => {
                setFailed(false);
                retry((n) => n + 1);
              }}
            >
              Retry
            </button>
          </p>
        ) : (
          <div role="status" aria-label="Loading deck" className="space-y-3">
            <SkeletonBlock className="h-6 w-1/2" />
            <SkeletonBlock className="h-40 w-full rounded-xl" />
          </div>
        )}
        <button type="button" className={button} onClick={close}>
          Cancel
        </button>
      </Dialog>
    );
  if (editing || !deck)
    return (
      <DeckForm
        editingDeck={deck}
        onCancel={close}
        onSaved={save}
        folders={folders}
      />
    );
  return (
    <DeckDetails
      deck={deck}
      close={close}
      edit={() => edit(true)}
      update={save}
      remove={() => remove(deck._id)}
    />
  );
}
export default function SlidesAdminView() {
  const [items, setItems] = useState<DeckItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);
  const [filters, change] = useState(initialFilters);
  const [list, setList] = useState(false);
  const [showFilters, expand] = useState(false);
  const [action, open] = useState<Action | null>(null);
  const [viewing, present] = useState<DeckItem | null>(null);
  useDashboardItem(items, present);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(
          "/api/content?module_type=deck&view=library",
          { signal: controller.signal },
        );
        const body = await response.json();
        if (!response.ok || !Array.isArray(body.data)) throw new Error();
        if (!controller.signal.aborted) {
          // A new upload may finish before the initial gallery request.
          setItems((current) => {
            if (!current.length) return body.data;
            const ids = new Set(current.map((item) => item._id));
            return [
              ...current,
              ...body.data.filter((item: DeckItem) => !ids.has(item._id)),
            ];
          });
        }
      } catch {
        if (!controller.signal.aborted) setError(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt]);
  const folders = useMemo(
    () =>
      Array.from(
        new Set(
          items.flatMap((item) =>
            item.payload.folder ? [item.payload.folder] : [],
          ),
        ),
      ).sort(),
    [items],
  );
  const visible = useMemo(() => filterDecks(items, filters), [items, filters]);
  const { format, folder, access, query, sort } = filters;
  const selected = [format, folder, access].filter(Boolean).length;
  const update = (values: Partial<typeof initialFilters>) =>
    change((prev) => ({ ...prev, ...values }));
  function save(item: DeckItem) {
    const compact = {
      ...item,
      payload: { ...item.payload, deck_url: undefined },
    };
    setItems((current) => [
      compact,
      ...current.filter((d) => d._id !== item._id),
    ]);
    if (!filterDecks([compact], filters).length) change(initialFilters);
    open(null);
  }
  function remove(id: string) {
    setItems((current) => current.filter((d) => d._id !== id));
    open(null);
  }
  const actions = {
    edit: (item: DeckItem) => open({ kind: "edit", id: item._id }),
    manage: (item: DeckItem) => open({ kind: "manage", id: item._id }),
  };
  return (
    <section className="@container space-y-5 text-zinc-50">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Slides
          </h1>
          {loading ? (
            <SkeletonBlock className="mt-1 h-4 w-36" />
          ) : (
            !error && (
              <p className="mt-1 text-xs text-zinc-400 sm:text-sm">
                {items.length} {items.length === 1 ? "deck" : "decks"} ·{" "}
                {items.filter((item) => item.is_public).length} public
                <span className="max-[360px]:hidden">
                  {" "}
                  · {folders.length}{" "}
                  {folders.length === 1 ? "folder" : "folders"}
                </span>
              </p>
            )
          )}
        </div>
        <button
          type="button"
          className={cn(primary, "shrink-0 whitespace-nowrap max-[360px]:px-3")}
          onClick={() => open({ kind: "new" })}
        >
          <Plus aria-hidden="true" className="size-4" />
          New deck
        </button>
      </header>
      {loading ? (
        <Loading />
      ) : error ? (
        <div role="alert" className={cn(panel, "space-y-3 p-8 text-center")}>
          <p>Couldn’t load your decks.</p>
          <button
            type="button"
            className={button}
            onClick={() => {
              setError(false);
              setLoading(true);
              retry((n) => n + 1);
            }}
          >
            Retry
          </button>
        </div>
      ) : !items.length ? (
        <div
          className={cn(
            panel,
            "grid justify-items-center gap-3 px-4 py-14 text-center",
          )}
        >
          <span className="grid size-16 place-items-center rounded-2xl bg-(--ink-panel) text-(--ink-chart)">
            <Presentation aria-hidden="true" className="size-7" />
          </span>
          <h2 className="text-xl font-semibold">Add your first deck</h2>
          <p className="max-w-sm text-sm text-zinc-400">
            Write a Marp deck in Markdown, upload a presentation or save a link.
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative min-w-0 flex-1">
              <Search
                aria-hidden="true"
                className="absolute top-3.5 left-3 size-4 text-zinc-400"
              />
              <input
                type="search"
                aria-label="Search decks"
                placeholder="Search"
                className={cn(field, "pl-9")}
                value={query}
                onChange={(e) => update({ query: e.target.value })}
              />
            </label>
            <button
              type="button"
              className={cn(
                button,
                "border border-zinc-800 bg-(--surface) max-sm:px-1 @4xl:hidden",
                showFilters && "border-accent/40 bg-accent/10",
              )}
              aria-label="Deck filters"
              aria-expanded={showFilters}
              aria-controls="deck-filters-panel"
              onClick={() => {
                expand(!showFilters);
              }}
            >
              <SlidersHorizontal aria-hidden="true" className="size-4" />
              <span className="max-sm:sr-only">Filters</span>
            </button>
            <div
              id="deck-filters-panel"
              className={cn(
                "order-last w-full grid-cols-2 gap-2 @4xl:order-none @4xl:flex @4xl:w-auto",
                showFilters ? "grid" : "hidden",
              )}
            >
              <select
                aria-label="Folder"
                value={folder}
                onChange={(e) => update({ folder: e.target.value })}
                className={cn(field, "px-2 @4xl:w-36")}
              >
                <option value="">All folders</option>
                {folders.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
              <select
                aria-label="Format"
                value={format}
                onChange={(e) => update({ format: e.target.value })}
                className={cn(field, "px-2 @4xl:w-36")}
              >
                <option value="">All formats</option>
                {FORMATS.map((f) => (
                  <option key={f} value={f}>
                    {FORMAT_LABELS[f]}
                  </option>
                ))}
              </select>
              <select
                aria-label="Visibility"
                value={access}
                onChange={(e) => update({ access: e.target.value })}
                className={cn(field, "px-2 @4xl:w-32")}
              >
                <option value="">All access</option>
                {VISIBILITIES.map((v) => (
                  <option key={v} value={v}>
                    {VISIBILITY_LABELS[v]}
                  </option>
                ))}
              </select>
              <select
                aria-label="Sort decks"
                value={sort}
                onChange={(e) => update({ sort: e.target.value })}
                className={cn(field, "px-2 @4xl:w-36")}
              >
                <option value="updated">Last updated</option>
                <option value="created">Newest first</option>
                <option value="title">Title A–Z</option>
              </select>
            </div>
            <div
              role="group"
              aria-label="View mode"
              className="flex rounded-xl border border-zinc-800 bg-(--surface) p-0.5"
            >
              {[false, true].map((value) => {
                const Icon = value ? List : LayoutGrid;
                return (
                  <button
                    type="button"
                    key={String(value)}
                    aria-label={value ? "List view" : "Gallery view"}
                    aria-pressed={value === list}
                    className={cn(
                      "grid size-10 place-items-center rounded-lg",
                      list === value
                        ? "bg-accent/10 text-accent"
                        : "text-zinc-400 hover:text-zinc-50",
                    )}
                    onClick={() => setList(value)}
                  >
                    <Icon aria-hidden="true" className="size-4" />
                  </button>
                );
              })}
            </div>
          </div>
          {!showFilters && (
            <p className="text-xs text-zinc-400 @4xl:hidden">
              Sorted by{" "}
              {sort === "created"
                ? "newest first"
                : sort === "title"
                  ? "title A–Z"
                  : "last update"}
            </p>
          )}
          {(query || selected > 0) && (
            <div className="flex items-center justify-between text-sm text-zinc-400">
              <span aria-live="polite">
                {visible.length} of {items.length} decks
              </span>
              <button
                type="button"
                className={button}
                onClick={() => change(initialFilters)}
              >
                <X aria-hidden="true" className="size-4" />
                Clear filters
              </button>
            </div>
          )}
          {visible.length ? (
            <div
              className={
                list
                  ? cn(panel, "divide-y divide-zinc-800 overflow-hidden")
                  : "grid gap-4 @2xl:grid-cols-2 @5xl:grid-cols-3"
              }
            >
              {visible.map((deck) => (
                <DeckCard
                  key={deck._id}
                  deck={deck}
                  list={list}
                  present={() => present(deck)}
                  actions={actions}
                />
              ))}
            </div>
          ) : (
            <p
              role="status"
              className={cn(
                panel,
                "px-4 py-10 text-center text-sm text-zinc-400",
              )}
            >
              No matching decks
            </p>
          )}
        </>
      )}
      {viewing && (
        <SlideViewer
          decks={visible}
          startIndex={Math.max(
            0,
            visible.findIndex((deck) => deck._id === viewing._id),
          )}
          onClose={() => present(null)}
        />
      )}
      {action &&
        createPortal(
          <DeckDialog
            action={action}
            folders={folders}
            close={() => open(null)}
            save={save}
            remove={remove}
          />,
          document.body,
        )}
    </section>
  );
}
