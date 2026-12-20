"use client";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ChartColumn, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import Dialog from "@/components/ui/Dialog";
import Toast from "@/components/ui/Toast";
import type { TodoDocument, TodoPayload, TodoPriority } from "./types";
import {
  indexTasks,
  selectTasks,
  todayKey,
  type Filter,
  type Sort,
} from "./tasks";
import { useTodos } from "./useTodos";
import TodoModal from "./TodoModal";
import TodoCard from "./components/TodoCard";
import TodoFilters from "./components/TodoFilters";
import TodoHeader from "./components/TodoHeader";
import TodoMetrics from "./components/TodoMetrics";
import QuickAddTodo from "./components/QuickAddTodo";
import TodoToolbar from "./components/TodoToolbar";
import TodoEmptyState from "./components/TodoEmptyState";
import TodoLoading from "./components/TodoLoading";

export default function TodoAdminView() {
  const {
    todos,
    loading,
    failed,
    reload,
    notice,
    dismiss,
    busy,
    save,
    toggle,
    deleteTasks,
    pending,
    undo,
  } = useTodos();
  const [filter, setFilter] = useState<Filter>("todo");
  const [sort, setSort] = useState<Sort>("due_date");
  const [query, search] = useState("");
  const [view, setView] = useState<"list" | "grid">("list");
  const [today, setToday] = useState(todayKey);
  const [insights, showInsights] = useState(false);
  const [editing, edit] = useState<TodoDocument | "new" | null>(null);
  const [confirm, ask] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    const timer = setInterval(() => setToday(todayKey()), 60000);
    return () => clearInterval(timer);
  }, []);
  const { counts, rows } = useMemo(
    () => indexTasks(todos, today),
    [todos, today],
  );
  const { groups, total } = useMemo(
    () => selectTasks(rows, filter, query, sort, view === "list"),
    [rows, filter, query, sort, view],
  );
  const selected =
    confirm === "clear"
      ? groups.flatMap(([, tasks]) => tasks)
      : todos.filter((t) => t._id === confirm);
  function active() {
    search("");
    setFilter("todo");
  }
  async function quick(
    title: string,
    priority: TodoPriority,
    due_date?: string,
  ) {
    setSaving(true);
    try {
      await save({ title, priority, due_date, completed: false });
      active();
    } finally {
      setSaving(false);
    }
  }
  async function saveEditor(payload: TodoPayload) {
    await save(payload, editing && editing !== "new" ? editing : undefined);
    if (editing === "new") active();
    edit(null);
  }
  return (
    <div className="@container space-y-4 pb-12 text-zinc-50 sm:space-y-5">
      <TodoHeader
        viewMode={view}
        onViewModeChange={setView}
        onAddTodo={() => edit("new")}
        loading={loading}
        onOpenInsights={() => showInsights(true)}
      />
      <QuickAddTodo onAdd={quick} isSaving={saving} loading={loading} />
      <section
        aria-label="Search, sort, and filter tasks"
        className="flex flex-col gap-3 @5xl:flex-row @5xl:items-center @5xl:justify-between"
      >
        <TodoFilters
          activeFilter={filter}
          onFilterChange={setFilter}
          counts={counts}
        />
        <TodoToolbar
          searchQuery={query}
          onSearchChange={search}
          sortBy={sort}
          onSortChange={setSort}
          done={filter === "done"}
        />
      </section>
      {failed && (
        <div
          role="alert"
          aria-labelledby="todo-error"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-danger/30 bg-danger/10 px-4 py-2 text-sm"
        >
          <span id="todo-error">
            Couldn’t load your tasks. Please try again.
          </span>
          <button
            aria-label="Retry loading tasks"
            className="min-h-11 px-3 font-semibold"
            disabled={!!busy.length || saving || !!pending.length}
            onClick={reload}
          >
            Retry
          </button>
        </div>
      )}
      {loading && <TodoLoading />}
      {!loading && (!failed || todos.length > 0) && (
        <div className="space-y-4">
          <div
            className={cn(
              "flex items-center justify-between gap-2 text-sm text-zinc-400",
              !query && filter !== "done" && "sr-only",
            )}
          >
            <span aria-live="polite">
              {total} {total === 1 ? "task" : "tasks"}
            </span>
            {filter === "done" && total > 0 && (
              <button
                className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 font-medium text-zinc-200 hover:bg-danger/10"
                disabled={!!busy.length}
                onClick={() => ask("clear")}
              >
                <Trash2 className="size-4" />
                Clear {query ? "matching" : "completed"}
              </button>
            )}
          </div>
          {!total && (
            <TodoEmptyState
              query={query}
              filter={filter}
              reset={() => (query ? search("") : active())}
            />
          )}
          {groups.map(([name, items]) => (
            <section
              key={name}
              aria-label={name || "Tasks"}
              className="space-y-2"
            >
              {groups.length > 1 && (
                <h2 className="flex items-center gap-2 pl-1 text-sm font-semibold">
                  {name}
                  <span className="text-xs font-normal text-zinc-400">
                    {items.length}
                  </span>
                </h2>
              )}
              <div
                className={
                  view === "grid"
                    ? "grid gap-3 @2xl:grid-cols-2 @5xl:grid-cols-3"
                    : "divide-y divide-zinc-800 overflow-hidden rounded-2xl border border-zinc-800 bg-(--surface) shadow-(--elevation)"
                }
              >
                {items.map((todo) => (
                  <TodoCard
                    key={todo._id}
                    todo={todo}
                    busy={busy.includes(todo._id)}
                    today={today}
                    viewMode={view}
                    onEdit={edit}
                    onDelete={ask}
                    onToggle={toggle}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
      {typeof document !== "undefined" &&
        createPortal(
          <>
            {editing && (
              <TodoModal
                todo={editing === "new" ? undefined : editing}
                onClose={() => edit(null)}
                onSave={saveEditor}
              />
            )}
            {insights && (
              <Dialog
                isOpen
                aria-labelledby="todo-insights-title"
                onClose={() => showInsights(false)}
                className="max-w-md rounded-2xl bg-(--surface) text-zinc-50"
              >
                <div className="max-h-[calc(100dvh-3rem)] overflow-y-auto">
                  <header className="flex items-center gap-3 border-b border-zinc-800 px-5 py-3">
                    <ChartColumn className="size-5 text-accent" />
                    <h2
                      className="flex-1 text-lg font-semibold"
                      id="todo-insights-title"
                    >
                      Task insights
                    </h2>
                    <button
                      className="grid size-11 place-items-center rounded-xl hover:bg-zinc-800/60"
                      aria-label="Close insights"
                      onClick={() => showInsights(false)}
                    >
                      <X className="size-5" />
                    </button>
                  </header>
                  <TodoMetrics
                    todos={todos}
                    today={today}
                    overdue={counts.overdue}
                  />
                </div>
              </Dialog>
            )}
            <ConfirmDialog
              isOpen={!!confirm}
              title={
                confirm === "clear" ? "Clear completed tasks?" : "Delete task?"
              }
              description={
                confirm === "clear"
                  ? "Permanently delete " +
                    selected.length +
                    " completed " +
                    (selected.length === 1 ? "task" : "tasks") +
                    " in this view? This cannot be undone."
                  : "You’ll have five seconds to undo this deletion."
              }
              confirmLabel={confirm === "clear" ? "Clear tasks" : "Delete"}
              onClose={() => ask(null)}
              onConfirm={() => deleteTasks(selected, confirm !== "clear")}
            />
            {pending.length > 0 ? (
              <div
                role="status"
                className="fixed inset-x-4 bottom-5 z-50 mx-auto flex max-w-xs items-center justify-between rounded-xl bg-(--ink-panel) px-4 py-1 text-sm text-(--ink-text) shadow-xl"
              >
                {pending.length === 1
                  ? "Task deleted"
                  : pending.length + " tasks deleted"}
                <button
                  className="min-h-11 px-2 font-semibold text-(--ink-chart)"
                  onClick={undo}
                >
                  Undo
                </button>
              </div>
            ) : (
              <Toast
                message={notice?.message ?? ""}
                type={notice?.type ?? "success"}
                isVisible={!!notice}
                onClose={dismiss}
              />
            )}
          </>,
          document.body,
        )}
    </div>
  );
}
