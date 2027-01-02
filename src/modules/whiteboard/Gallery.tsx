"use client";
import { useState, useMemo } from "react";
import { Star, LayoutGrid, List, Search, X, PenLine } from "lucide-react";
import { cn } from "@/lib/utils";
import { type Board, defaults, filterBoards } from "./library";
import { button, field, panel } from "./ui";
import WhiteboardCard, { type Actions } from "./WhiteboardCard";

export default function Gallery({
  boards,
  openBoard,
  actions,
}: {
  boards: Board[];
  openBoard: (board: Board) => void;
  actions?: Actions;
}) {
  const [now] = useState(Date.now);
  const [compact, changeLayout] = useState(false);
  const [filters, set] = useState({
    ...defaults,
    sort: actions ? defaults.sort : ("favorites" as const),
  });
  const tags = useMemo(
    () => [...new Set(boards.flatMap((b) => b.payload.tags))].sort(),
    [boards],
  );
  const activeTag = tags.includes(filters.tag) ? filters.tag : "";
  const effectiveFilters = useMemo(
    () =>
      activeTag === filters.tag ? filters : { ...filters, tag: activeTag },
    [activeTag, filters],
  );
  const rows = useMemo(
    () => filterBoards(boards, effectiveFilters),
    [boards, effectiveFilters],
  );
  const filtered =
    effectiveFilters.query ||
    effectiveFilters.tag ||
    effectiveFilters.favorites ||
    effectiveFilters.visibility !== "all";
  if (!boards.length)
    return (
      <div className={cn(panel, "p-10 text-center text-zinc-400")}>
        <PenLine className="mx-auto mb-3 size-7" />
        {actions
          ? "Choose a starting point above to create your first whiteboard."
          : "No whiteboards shared yet."}
      </div>
    );
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {!actions && (
          <p className="text-sm text-zinc-400">
            {rows.length} shared {rows.length === 1 ? "board" : "boards"}
          </p>
        )}
        {actions && (
          <h2 className="mr-auto text-lg font-semibold tracking-tight">
            Your boards{" "}
            <span className="ml-1 text-sm font-normal text-zinc-400">
              {rows.length}
            </span>
          </h2>
        )}
        <div className={cn(panel, "ml-auto flex rounded-xl p-0.5")}>
          {[LayoutGrid, List].map((Icon, i) => (
            <button
              key={i}
              className={cn(
                button,
                "rounded-lg px-2",
                compact === !!i && "bg-zinc-800",
              )}
              aria-pressed={compact === !!i}
              aria-label={i ? "List view" : "Grid view"}
              onClick={() => changeLayout(!!i)}
            >
              <Icon className="size-4" />
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 @2xl:flex @2xl:flex-wrap">
        <label className="relative col-span-2 w-full @3xl:w-auto @3xl:flex-1 @3xl:basis-48">
          <Search className="absolute left-3 top-3.5 size-4 text-zinc-400" />
          <input
            type="search"
            aria-label="Search whiteboards"
            className={cn(field, "pl-9")}
            placeholder="Search boards and tags"
            value={filters.query}
            onChange={(e) => set({ ...filters, query: e.target.value })}
          />
        </label>
        {actions && (
          <button
            className={cn(
              button,
              panel,
              "flex-1 rounded-xl @2xl:flex-none",
              filters.favorites && "bg-warning/10 text-zinc-50 border-warning",
            )}
            aria-pressed={filters.favorites}
            onClick={() => set({ ...filters, favorites: !filters.favorites })}
          >
            <Star
              className="size-4"
              fill={filters.favorites ? "currentColor" : "none"}
            />
            Favorites
          </button>
        )}
        {actions && (
          <select
            className={cn(field, "flex-1 basis-28 px-2 text-sm @2xl:max-w-32")}
            aria-label="Visibility"
            value={filters.visibility}
            onChange={(e) => set({ ...filters, visibility: e.target.value })}
          >
            <option value="all">All access</option>
            <option value="private">Private</option>
            <option value="public">Public</option>
          </select>
        )}
        <select
          className={cn(field, "flex-1 basis-24 px-2 text-sm @2xl:max-w-36")}
          aria-label="Filter by tag"
          value={activeTag}
          onChange={(e) => set({ ...filters, tag: e.target.value })}
        >
          <option value="">All tags</option>
          {tags.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <select
          className={cn(field, "flex-1 basis-32 px-2 text-sm @2xl:max-w-40")}
          aria-label="Sort boards"
          value={filters.sort}
          onChange={(e) =>
            set({ ...filters, sort: e.target.value as typeof filters.sort })
          }
        >
          <option value="updated">Last edited</option>
          <option value="created">Newest first</option>
          <option value="name">Name A–Z</option>
          <option value="favorites">Favorites first</option>
        </select>
      </div>
      {filtered && (
        <button
          className={button}
          onClick={() => set({ ...defaults, sort: filters.sort })}
        >
          <X className="size-4" />
          Clear filters
        </button>
      )}
      {rows.length ? (
        <div
          className={
            compact
              ? cn(panel, "divide-y divide-zinc-800 overflow-hidden")
              : "grid grid-cols-1 gap-4 @xl:grid-cols-2 @4xl:grid-cols-3"
          }
        >
          {rows.map((board) => (
            <WhiteboardCard
              key={board._id}
              {...{ board, now, actions, compact, openBoard }}
            />
          ))}
        </div>
      ) : (
        <p className="py-10 text-center text-zinc-400">
          No whiteboards match your filters.
        </p>
      )}
    </section>
  );
}
