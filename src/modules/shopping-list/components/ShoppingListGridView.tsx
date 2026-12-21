"use client";
import React from "react";
import { useState } from "react";
import { AnimatePresence } from "framer-motion";
import { Plus, Search, ShoppingBag, X } from "lucide-react";
import { cn } from "@/lib/utils";
import ListCard from "./ListCard";
import ShoppingListSkeleton from "./ShoppingListSkeleton";
import { ShoppingListDocument, ShoppingListTab } from "../types";

interface ShoppingListGridViewProps {
  lists: ShoppingListDocument[];
  loading: boolean;
  activeTab: ShoppingListTab;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onCreateList: (title: string) => void;
  onSelectList: (id: string) => void;
  onDuplicateList: (list: ShoppingListDocument) => void;
  onDeleteList: (id: string) => void;
  isSaving: boolean;
}

export default function ShoppingListGridView({
  lists,
  loading,
  activeTab,
  searchQuery,
  onSearchChange,
  onCreateList,
  onSelectList,
  onDuplicateList,
  onDeleteList,
  isSaving,
}: ShoppingListGridViewProps) {
  const [newListTitle, setNewListTitle] = useState("");

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (newListTitle.trim()) {
      onCreateList(newListTitle);
      setNewListTitle("");
    }
  };

  return (
    <>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <form
          onSubmit={handleCreateSubmit}
          className="group relative flex items-center gap-2 lg:col-span-2"
        >
          <Plus
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500 transition-colors",
              isSaving
                ? "animate-spin text-accent"
                : "group-focus-within:text-accent",
            )}
          />
          <input
            type="text"
            aria-label="Create a new shopping list"
            value={newListTitle}
            onChange={(event) => setNewListTitle(event.target.value)}
            placeholder="List name"
            className="min-w-0 flex-1 rounded-2xl border border-zinc-800 bg-zinc-900 py-4 pl-11 pr-4 text-sm text-zinc-50 outline-none transition-colors placeholder:text-zinc-600 focus:border-accent/40 focus:ring-1 focus:ring-accent/30"
            disabled={isSaving}
          />
          <button
            type="submit"
            className="min-h-11 shrink-0 rounded-xl bg-accent px-3 text-sm font-medium text-zinc-50 hover:bg-accent-hover disabled:opacity-60"
            disabled={isSaving || !newListTitle.trim()}
          >
            Create list
          </button>
        </form>

        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
          />
          <input
            type="text"
            aria-label="Search shopping lists"
            value={searchQuery}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search lists..."
            className="w-full rounded-2xl border border-zinc-800 bg-zinc-900 py-4 pl-11 pr-10 text-sm text-zinc-50 outline-none transition-colors placeholder:text-zinc-600 focus:border-zinc-700 focus:ring-1 focus:ring-accent/30"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              className="absolute right-3 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-md text-zinc-500 transition-colors hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              aria-label="Clear search"
            >
              <X aria-hidden="true" className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      {loading ? (
        <ShoppingListSkeleton />
      ) : lists.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          <AnimatePresence mode="popLayout">
            {lists.map((list) => (
              <ListCard
                key={list._id}
                list={list}
                onOpen={onSelectList}
                onDuplicate={onDuplicateList}
                onDelete={onDeleteList}
              />
            ))}
          </AnimatePresence>
        </div>
      ) : (
        <div className="rounded-3xl border-2 border-dashed border-zinc-800 bg-zinc-900/20 px-6 py-10 sm:py-16 text-center">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-3xl bg-zinc-900">
            <ShoppingBag aria-hidden="true" className="h-8 w-8 text-zinc-700" />
          </div>
          <h2 className="text-lg font-semibold text-zinc-200">
            {searchQuery.trim()
              ? "No matching lists"
              : activeTab === "active"
                ? "No active lists yet"
                : "No completed lists"}
          </h2>
          <p className="mt-2 text-sm text-zinc-500">
            {searchQuery.trim()
              ? "Try a different list name."
              : activeTab === "active"
                ? "Start with a name like Weekly groceries, then add items as you go."
                : "Completed lists will appear here once you finish them."}
          </p>
        </div>
      )}
    </>
  );
}
