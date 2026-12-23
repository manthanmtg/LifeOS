"use client";

import {
  Search,
  ShoppingBasket,
  CheckCheck,
  SearchX,
  X,
  Plus,
} from "lucide-react";
import { cn } from "@/lib/utils";
import ListCard from "./ListCard";
import ShoppingListSkeleton from "./ShoppingListSkeleton";
import ShoppingListHeader from "./ShoppingListHeader";
import ShoppingTemplates from "./ShoppingTemplates";
import { filterLists, summarizeList } from "../helpers";
import { ShoppingListDocument, ShoppingListTab } from "../types";

interface ShoppingListGridViewProps {
  lists: ShoppingListDocument[];
  loading: boolean;
  loadFailed: boolean;
  onRetry: () => void;
  activeTab: ShoppingListTab;
  onTabChange: (tab: ShoppingListTab) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onCreateList: (title: string, items?: string[]) => Promise<boolean>;
  onSelectList: (id: string) => void;
  onDuplicateList: (list: ShoppingListDocument) => void;
  onDeleteList: (id: string) => void;
  isSaving: boolean;
}

export default function ShoppingListGridView({
  lists,
  loading,
  loadFailed,
  onRetry,
  activeTab,
  onTabChange,
  searchQuery,
  onSearchChange,
  onCreateList,
  onSelectList,
  onDuplicateList,
  onDeleteList,
  isSaving,
}: ShoppingListGridViewProps) {
  const active = lists.filter((list) => !list.payload.is_completed);
  const filtered = filterLists(lists, activeTab, searchQuery);
  const searching = !!searchQuery.trim();
  const EmptyIcon = searching
    ? SearchX
    : activeTab === "active"
      ? ShoppingBasket
      : CheckCheck;
  const templates = (
    <ShoppingTemplates
      initiallyOpen={!lists.length}
      onCreateList={onCreateList}
      isSaving={isSaving}
    />
  );
  return (
    <>
      <ShoppingListHeader
        active={active.length}
        remaining={active.reduce(
          (sum, list) => sum + summarizeList(list.payload).remainingItems,
          0,
        )}
        isSaving={isSaving}
        disabled={loading || loadFailed}
        onCreateList={onCreateList}
      />
      {!lists.length && !loading && !loadFailed && templates}
      <section className="space-y-4">
        <div className="flex flex-col-reverse gap-3 border-b border-zinc-800 @lg:flex-row @lg:items-center @lg:justify-between">
          <div
            role="tablist"
            aria-label="Shopping list views"
            className="flex gap-6"
          >
            {(["active", "completed"] as const).map((tab) => (
              <button
                key={tab}
                id={`tab-${tab}`}
                role="tab"
                aria-controls="list-results"
                aria-selected={activeTab === tab}
                tabIndex={activeTab === tab ? 0 : -1}
                onClick={() => onTabChange(tab)}
                onKeyDown={(e) => {
                  if (
                    ["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)
                  ) {
                    e.preventDefault();
                    const next =
                      e.key === "Home"
                        ? "active"
                        : e.key === "End"
                          ? "completed"
                          : tab === "active"
                            ? "completed"
                            : "active";
                    onTabChange(next);
                    document.getElementById(`tab-${next}`)?.focus();
                  }
                }}
                className={cn(
                  "flex min-h-12 items-center gap-2 border-b-2 text-sm font-semibold capitalize @lg:min-h-15",
                  tab === activeTab
                    ? "border-accent text-zinc-50"
                    : "border-transparent text-zinc-400 hover:text-zinc-100",
                )}
              >
                {tab}{" "}
                <span
                  className={cn(
                    "min-w-6 rounded-lg px-1.5 py-0.5 text-xs tabular-nums",
                    tab === activeTab
                      ? "bg-accent/15 text-zinc-100"
                      : "bg-zinc-800/60",
                  )}
                >
                  {tab === "active"
                    ? active.length
                    : lists.length - active.length}
                </span>
              </button>
            ))}
          </div>
          <div className="flex items-center rounded-xl border border-zinc-800 bg-(--surface) pl-3 focus-within:border-accent @lg:w-64">
            <Search className="size-4 shrink-0 text-zinc-500" aria-hidden />
            <input
              aria-label="Search shopping lists"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search lists or items"
              className="min-h-11 min-w-0 flex-1 px-2 text-base placeholder:text-zinc-500 focus-visible:outline-none! @lg:text-sm"
            />
            {searchQuery && (
              <button
                className="grid size-11 place-items-center text-zinc-400"
                aria-label="Clear search"
                onClick={() => onSearchChange("")}
              >
                <X className="size-4" />
              </button>
            )}
          </div>
        </div>
        <div
          role="tabpanel"
          id="list-results"
          aria-labelledby={`tab-${activeTab}`}
        >
          {loading ? (
            <ShoppingListSkeleton />
          ) : loadFailed ? (
            <div role="alert" className="surface p-6 text-center">
              Couldn’t load shopping lists.{" "}
              <button onClick={onRetry} className="font-semibold underline">
                Try again
              </button>
            </div>
          ) : filtered.length ? (
            <div className="grid gap-4 @xl:grid-cols-2 @4xl:grid-cols-3">
              {filtered.map((list) => (
                <ListCard
                  key={list._id}
                  list={list}
                  onOpen={onSelectList}
                  onDuplicate={onDuplicateList}
                  onDelete={onDeleteList}
                  isSaving={isSaving}
                />
              ))}
            </div>
          ) : (
            <div className="surface flex flex-col items-center justify-center gap-4 px-5 py-9 text-center @xl:flex-row @xl:gap-5 @xl:py-12 @xl:text-left">
              <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-accent/10">
                <EmptyIcon className="size-7 text-accent" aria-hidden />
              </span>
              <div>
                <h2 className="font-semibold text-zinc-50">
                  {searching
                    ? "No matching lists"
                    : activeTab === "active"
                      ? "No active lists yet"
                      : "No completed lists yet"}
                </h2>
                <p className="mt-1 text-sm text-zinc-400">
                  {searching
                    ? "Try another name or item."
                    : activeTab === "active"
                      ? "Create a list or choose a template to get started."
                      : "Finish a trip to keep your list here for next time."}
                </p>
              </div>
              {searching ? (
                <button
                  className="min-h-11 px-3 text-sm font-semibold underline"
                  onClick={() => onSearchChange("")}
                >
                  Reset search
                </button>
              ) : (
                activeTab === "active" && (
                  <button
                    className="flex min-h-11 items-center gap-2 rounded-xl border border-zinc-700 px-4 text-sm font-semibold hover:bg-zinc-800 @xl:ml-4"
                    onClick={() =>
                      document.getElementById("shopping-list-name")?.focus()
                    }
                  >
                    <Plus className="size-4" aria-hidden />
                    New list
                  </button>
                )
              )}
            </div>
          )}
        </div>
      </section>
      {lists.length > 0 && templates}
    </>
  );
}
