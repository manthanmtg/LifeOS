"use client";
import Link from "@/components/shell/AdminNavigation";
import {
  ChartColumn,
  Home,
  ChevronRight,
  List,
  LayoutGrid,
  Plus,
} from "lucide-react";
import { cn } from "@/lib/utils";
interface Props {
  loading?: boolean;
  onAddTodo: () => void;
  onOpenInsights: () => void;
  viewMode: "list" | "grid";
  onViewModeChange: (mode: "list" | "grid") => void;
}
export default function TodoHeader({
  loading,
  onAddTodo,
  onOpenInsights,
  viewMode,
  onViewModeChange,
}: Props) {
  return (
    <header className="flex items-center justify-between gap-2">
      <nav aria-label="Task breadcrumbs" className="flex items-center gap-2">
        <Link
          href="/admin"
          aria-label="Back to admin portal"
          className="hidden size-11 place-items-center rounded-xl border border-zinc-800 bg-(--surface) text-zinc-400 hover:text-zinc-50 @xl:grid"
        >
          <Home className="size-4" />
        </Link>
        <ChevronRight
          aria-hidden="true"
          className="hidden size-4 text-zinc-400 @xl:block"
        />
        <h1 className="text-2xl font-bold tracking-tight @xl:text-3xl">
          Tasks
        </h1>
      </nav>
      <div className="flex items-center gap-1 @xl:gap-3">
        <button
          onClick={onOpenInsights}
          disabled={loading}
          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl text-sm font-medium hover:bg-zinc-800/60 @xl:px-3"
          aria-label="Insights"
          title="Insights"
        >
          <ChartColumn className="size-4" />
          <span className="hidden @xl:block">Insights</span>
        </button>
        <div
          role="group"
          aria-label="Task view"
          className="flex rounded-xl border border-zinc-800 bg-(--surface) p-0.5"
        >
          {(["list", "grid"] as const).map((mode) => {
            const Icon = mode === "list" ? List : LayoutGrid;
            return (
              <button
                key={mode}
                aria-label={mode === "list" ? "List view" : "Grid view"}
                title={mode === "list" ? "List view" : "Grid view"}
                aria-pressed={viewMode === mode}
                onClick={() => onViewModeChange(mode)}
                className={cn(
                  "grid size-10 place-items-center rounded-lg @xl:h-9",
                  viewMode === mode
                    ? "bg-accent/10 text-accent"
                    : "text-zinc-400 hover:text-zinc-50",
                )}
              >
                <Icon className="size-4" />
              </button>
            );
          })}
        </div>
        <button
          onClick={onAddTodo}
          disabled={loading}
          aria-label="New task"
          title="New task"
          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl bg-zinc-50 text-sm font-semibold text-zinc-950 hover:bg-zinc-200 @[20rem]:px-3"
        >
          <Plus className="size-4" />
          <span className="hidden @[20rem]:block">New task</span>
        </button>
      </div>
    </header>
  );
}
