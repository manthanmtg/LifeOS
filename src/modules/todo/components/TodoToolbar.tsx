"use client";
import { Search, ArrowDownWideNarrow, ChevronDown } from "lucide-react";
import type { Sort } from "../tasks";
interface Props {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  sortBy: Sort;
  onSortChange: (s: Sort) => void;
  done: boolean;
}
export default function TodoToolbar({
  searchQuery,
  onSearchChange,
  sortBy,
  onSortChange,
  done,
}: Props) {
  return (
    <div className="flex min-w-0 flex-1 items-center justify-end gap-2 @4xl:flex-none">
      <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border border-zinc-800 bg-(--surface) px-3 focus-within:ring-2 focus-within:ring-accent/50">
        <Search className="size-4 shrink-0 text-zinc-400" />
        <input
          type="search"
          aria-label="Search tasks"
          placeholder="Search tasks"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          className="min-w-0 w-full bg-transparent text-base outline-none placeholder:text-zinc-400 sm:text-sm @4xl:w-32"
        />
      </label>
      {!done && (
        <label className="relative flex min-h-11 items-center rounded-xl border border-zinc-800 bg-(--surface) focus-within:ring-2 focus-within:ring-accent/50">
          <ArrowDownWideNarrow className="pointer-events-none absolute left-3 size-4 text-zinc-400" />
          <select
            aria-label="Sort tasks"
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value as Sort)}
            className="min-h-11 cursor-pointer appearance-none rounded-xl bg-transparent pr-7 pl-9 text-base font-medium outline-none sm:text-sm"
          >
            <option value="due_date">Due date</option>
            <option value="priority">Priority</option>
            <option value="recent">Newest</option>
          </select>
          <ChevronDown className="pointer-events-none absolute right-2 size-3.5 text-zinc-400" />
        </label>
      )}
    </div>
  );
}
