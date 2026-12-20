"use client";
import { ListChecks, Search } from "lucide-react";
import type { Filter } from "../tasks";

const messages: Record<Filter, string> = {
  todo: "No active tasks",
  today: "Nothing due today",
  overdue: "No overdue tasks",
  high: "No high priority tasks",
  done: "No completed tasks",
};
export default function TodoEmptyState({
  query,
  filter,
  reset,
}: {
  query: string;
  filter: Filter;
  reset: () => void;
}) {
  const Icon = query ? Search : ListChecks;
  return (
    <div className="grid justify-items-center gap-2 rounded-2xl border border-zinc-800 bg-(--surface) px-4 py-10 text-center">
      <span className="mb-1 grid size-12 place-items-center rounded-xl bg-accent/10 text-accent">
        <Icon className="size-6" />
      </span>
      <h2 className="font-semibold">
        {query ? "No matching tasks" : messages[filter]}
      </h2>
      {query || filter !== "todo" ? (
        <button
          className="min-h-11 rounded-xl px-3 text-sm font-medium hover:bg-zinc-800/60"
          onClick={reset}
        >
          {query ? "Clear search" : "View active tasks"}
        </button>
      ) : (
        <p className="text-sm text-zinc-400">
          Type a task above and press Enter to add it.
        </p>
      )}
    </div>
  );
}
