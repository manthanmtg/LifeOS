"use client";
import { useState, useEffect, useRef, useMemo } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import {
  Columns3,
  List,
  Plus,
  Scan,
  SlidersHorizontal,
  Trash2,
  X,
  Search,
  CircleDashed,
  CircleDot,
  Eye,
  CircleCheck,
} from "lucide-react";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { cn } from "@/lib/utils";
import { trackEvent } from "@/lib/analytics";
import { useDashboardItem } from "@/hooks/useDashboardItem";
import type { CompassTask } from "./types";
import {
  columns,
  initialFilters,
  priorities,
  selectTasks,
  todayKey,
  updateTask,
  button,
  field,
  panel,
  primary,
  type Scope,
  type Status,
} from "./board";
import CompassMetrics from "./CompassMetrics";
import CompassTaskCard from "./CompassTaskCard";

const WorkspaceModal = dynamic(() => import("./WorkspaceModal"), {
  loading: () => (
    <div className="fixed inset-0 z-[100] grid place-items-center bg-(--ink-panel)/40 p-4">
      <div
        role="status"
        aria-label="Opening task"
        className={cn(panel, "w-full max-w-3xl space-y-5 p-6")}
      >
        <SkeletonBlock className="h-9 w-2/3" />
        <SkeletonBlock className="h-44 w-full" />
        <SkeletonBlock className="h-20 w-full" />
      </div>
    </div>
  ),
});
const icons = {
  backlog: CircleDashed,
  in_progress: CircleDot,
  review: Eye,
  done: CircleCheck,
};
const scopeNames = {
  all: "All tasks",
  today: "Due today",
  overdue: "Overdue",
  attention: "Attention",
  focus: "In progress",
};
function Loading() {
  return (
    <div className="space-y-5" role="status" aria-label="Loading board">
      <SkeletonBlock className="h-10 w-48" />
      <SkeletonBlock className="h-36 w-full rounded-2xl" />
      <SkeletonBlock className="h-14 w-full" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {columns.map((c) => (
          <div key={c.id} className="space-y-3">
            <SkeletonBlock className="h-6 w-1/2" />
            <SkeletonBlock className="h-32 w-full" />
            <SkeletonBlock className="h-24 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function CompassAdminView() {
  const [tasks, setTasks] = useState<CompassTask[]>([]);
  const [loading, load] = useState(true);
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  const [error, report] = useState("");
  const [today, setToday] = useState(todayKey);
  const [workspace, open] = useState<CompassTask | null>(null);
  const [scope, setScope] = useState<Scope>("all");
  const [list, setList] = useState(
    () =>
      typeof window !== "undefined" &&
      !!window.matchMedia?.("(max-width: 639px)")?.matches,
  );
  const [filters, filter] = useState(initialFilters);
  const [expanded, expand] = useState(false);
  const [title, setTitle] = useState("");
  const [status, setStatus] = useState<Status>("backlog");
  const [saving, save] = useState(false);
  const [pending, setPending] = useState<string[]>([]);
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, hover] = useState<string | null>(null);
  const [deleting, confirm] = useState<CompassTask | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useDashboardItem(tasks, open);
  useEffect(() => {
    const timer = setInterval(() => setToday(todayKey()), 60000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    async function fetchTasks() {
      try {
        const response = await fetch("/api/content?module_type=compass_task", {
          signal: controller.signal,
        });
        const result = await response.json();
        if (!response.ok || !Array.isArray(result.data)) throw new Error();
        if (!controller.signal.aborted) setTasks(result.data);
      } catch {
        if (!controller.signal.aborted) fail(true);
      } finally {
        if (!controller.signal.aborted) load(false);
      }
    }
    void fetchTasks();
    return () => controller.abort();
  }, [attempt]);
  const visible = useMemo(
    () => selectTasks(tasks, scope, filters, today),
    [tasks, scope, filters, today],
  );
  const tags = useMemo(
    () =>
      Array.from(new Set(tasks.flatMap((t) => t.payload.category_tags))).sort(),
    [tasks],
  );
  const limited = !!(
    filters.query ||
    filters.tag ||
    filters.priority ||
    scope !== "all"
  );
  const focus = scope === "focus";
  function changeScope(value: Scope) {
    setScope(value);
    filter(initialFilters);
    setStatus(value === "focus" ? "in_progress" : "backlog");
  }
  function replace(next: CompassTask) {
    setTasks((prev) =>
      prev.map((task) => (task._id === next._id ? next : task)),
    );
  }
  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (saving || !title.trim()) return;
    save(true);
    report("");
    try {
      const response = await fetch("/api/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          module_type: "compass_task",
          is_public: false,
          payload: {
            title: title.trim(),
            status,
            priority: "p3",
            comments: [],
            category_tags: [],
            links: [],
            checklist: [],
          },
        }),
      });
      const { data } = await response.json();
      if (!response.ok || !data?._id) throw new Error();
      setTasks((prev) => [data, ...prev]);
      setTitle("");
      if (!selectTasks([data], scope, filters, today).length)
        changeScope("all");
    } catch {
      report("Couldn’t add the task. Your title is still here. Try again.");
    } finally {
      save(false);
    }
  }
  async function change(task: CompassTask, next: Status | "delete") {
    const id = task._id;
    if (pending.includes(id) || next === task.payload.status) return;
    report("");
    setPending((prev) => [...prev, id]);
    try {
      if (next === "delete") {
        const response = await fetch("/api/content/" + id, {
          method: "DELETE",
        });
        if (!response.ok || !(await response.json()).data?.success)
          throw new Error();
        setTasks((prev) => prev.filter((t) => t._id !== id));
      } else {
        replace(await updateTask(task, { ...task.payload, status: next }));
        void trackEvent({
          module: "compass",
          action: "update_status",
          label: next,
          metadata: { task_id: id },
        });
      }
    } catch {
      report(
        next === "delete"
          ? "Couldn’t delete this task. Please retry."
          : "Move failed. The task is still in its original column.",
      );
    } finally {
      setPending((prev) => prev.filter((key) => key !== id));
    }
  }
  function drag(id: string | null) {
    setDragId(id);
    hover(null);
  }
  function drop(e: React.DragEvent, target: Status | "delete") {
    e.preventDefault();
    drag(null);
    const task = tasks.find((t) => t._id === dragId);
    if (!task) return;
    if (target === "delete") confirm(task);
    else void change(task, target);
  }
  if (loading) return <Loading />;
  if (failed)
    return (
      <div role="alert" className={cn(panel, "space-y-3 p-8 text-center")}>
        <p>Couldn’t load your Compass board.</p>
        <button
          className={primary}
          onClick={() => {
            load(true);
            fail(false);
            retry((n) => n + 1);
          }}
        >
          Retry
        </button>
      </div>
    );
  return (
    <section className="@container space-y-4 text-zinc-50">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-2xl font-bold tracking-tight sm:text-3xl">
          Compass
        </h1>
        <button
          aria-pressed={focus}
          title={focus ? "Exit Focus" : "Focus Mode"}
          className={cn(
            button,
            "max-[400px]:px-1 max-[360px]:text-xs",
            focus && "bg-accent/10",
          )}
          onClick={() => changeScope(focus ? "all" : "focus")}
        >
          <Scan className="size-4" />
          <span className="max-[360px]:sr-only">
            {focus ? "Exit Focus" : "Focus Mode"}
          </span>
        </button>
        <div className={cn(panel, "flex rounded-xl p-0.5")}>
          {[false, true].map((mode) => {
            const Icon = mode ? List : Columns3;
            return (
              <button
                key={String(mode)}
                className={cn(
                  button,
                  "rounded-lg px-2",
                  mode === list && "bg-zinc-800/80 text-zinc-50",
                )}
                aria-label={mode ? "List view" : "Board view"}
                aria-pressed={mode === list}
                onClick={() => setList(mode)}
              >
                <Icon className="size-4" />
                <span className="hidden @lg:inline">
                  {mode ? "List" : "Board"}
                </span>
              </button>
            );
          })}
        </div>
      </header>
      <CompassMetrics
        tasks={tasks}
        today={today}
        scope={scope}
        choose={changeScope}
      />
      <div className="flex flex-wrap items-center gap-2">
        <form
          onSubmit={create}
          className={cn(
            panel,
            "flex min-w-0 basis-full items-center gap-1 rounded-xl p-1 focus-within:border-accent @3xl:flex-1",
          )}
        >
          <input
            ref={input}
            className="min-h-11 min-w-0 flex-1 bg-transparent px-2 text-base outline-none placeholder:text-zinc-400 sm:text-sm"
            aria-label="New task title"
            placeholder="New task title"
            maxLength={200}
            value={title}
            readOnly={saving}
            onChange={(e) => setTitle(e.target.value)}
          />
          <select
            aria-label="New task status"
            className="min-h-11 w-24 rounded-lg bg-zinc-800/40 px-1 text-xs font-medium @md:w-32 @md:px-2 @md:text-sm"
            disabled={saving}
            value={status}
            onChange={(e) => setStatus(e.target.value as Status)}
          >
            {columns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
          <button
            aria-label="Add task"
            className={cn(primary, "rounded-lg")}
            disabled={saving || !title.trim()}
          >
            <Plus className="size-4" />
            <span className="hidden @lg:inline">
              {saving ? "Adding…" : "Add task"}
            </span>
          </button>
        </form>
        <label className="relative min-w-0 flex-1 @3xl:max-w-56">
          <Search className="absolute left-3 top-3.5 size-4 text-zinc-400" />
          <input
            className={cn(field, "pl-9")}
            type="search"
            aria-label="Search tasks"
            placeholder="Search tasks"
            value={filters.query}
            onChange={(e) => filter({ ...filters, query: e.target.value })}
          />
        </label>
        <button
          className={cn(
            button,
            panel,
            "rounded-xl",
            expanded && "border-accent",
          )}
          aria-expanded={expanded}
          onClick={() => expand(!expanded)}
        >
          <SlidersHorizontal className="size-4" />
          Filter
        </button>
      </div>

      {expanded && (
        <div className={cn(panel, "flex flex-wrap items-center gap-2 p-2")}>
          <div className="flex flex-wrap items-center gap-1">
            <span className="px-2 text-sm font-medium">Priority</span>
            {["", ...priorities.map(([p]) => p)].map((value) => (
              <button
                key={value}
                aria-pressed={filters.priority === value}
                onClick={() => filter({ ...filters, priority: value })}
                className={cn(
                  button,
                  "px-2",
                  filters.priority === value &&
                    "bg-accent/10 ring-1 ring-accent/40",
                )}
              >
                {value.toUpperCase() || "All"}
              </button>
            ))}
          </div>
          <select
            aria-label="Filter by tag"
            className={cn(field, "flex-1 basis-32")}
            value={filters.tag}
            onChange={(e) => filter({ ...filters, tag: e.target.value })}
          >
            <option value="">All tags</option>
            {tags.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <select
            aria-label="Order tasks"
            className={cn(field, "flex-1 basis-36")}
            value={filters.sort}
            onChange={(e) => filter({ ...filters, sort: e.target.value })}
          >
            <option value="default">Attention first</option>
            <option value="date">Target date</option>
            <option value="priority">Highest priority</option>
            <option value="updated">Last updated</option>
          </select>
        </div>
      )}
      {limited && (
        <div className="flex flex-wrap items-center justify-between gap-1 text-sm text-zinc-300">
          <span aria-live="polite" className="min-w-0 truncate">
            {[
              scopeNames[scope],
              filters.priority.toUpperCase(),
              filters.tag,
              visible.length + " of " + tasks.length,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
          <button className={button} onClick={() => changeScope("all")}>
            <X className="size-4" />
            Clear filters
          </button>
          {scope === "attention" && (
            <p className="w-full text-xs text-zinc-400">
              Open P1 tasks, reviews, deadlines through today and work idle for
              over a week.
            </p>
          )}
        </div>
      )}
      {error && (
        <div
          className="flex items-center justify-between rounded-xl bg-danger/10 px-3 text-sm"
          role="alert"
        >
          {error}
          <button
            aria-label="Dismiss error"
            className={button}
            onClick={() => report("")}
          >
            <X className="size-4" />
          </button>
        </div>
      )}
      {limited && !visible.length ? (
        <div className={cn(panel, "p-8 text-center text-sm text-zinc-300")}>
          {scope === "focus" &&
          !filters.query &&
          !filters.tag &&
          !filters.priority
            ? "Nothing in progress. Add a task above to start."
            : "No matching tasks"}
        </div>
      ) : (
        <div
          className={cn(
            "grid items-start gap-4",
            !list && !focus && "@xl:grid-cols-2 @5xl:grid-cols-4",
          )}
        >
          {columns.map((col) => {
            const items = visible.filter((t) => t.payload.status === col.id);
            const Icon = icons[col.id];
            if (
              (focus && col.id !== "in_progress") ||
              (list && !items.length && (limited || visible.length > 0))
            )
              return null;
            return (
              <section
                key={col.id}
                aria-label={col.title + " tasks"}
                onDragOver={(e) => {
                  if (dragId) {
                    e.preventDefault();
                    hover(col.id);
                  }
                }}
                onDrop={(e) => drop(e, col.id)}
                className={cn(
                  "min-w-0 rounded-2xl",
                  !list && "bg-zinc-800/35 p-2",
                  over === col.id && "ring-2 ring-accent",
                )}
              >
                <header className="flex items-center gap-2 pl-2">
                  <Icon className={cn("size-4", col.color)} />
                  <h2 className="text-sm font-semibold">{col.title}</h2>
                  <span className="text-xs font-medium tabular-nums text-zinc-400">
                    {items.length}
                  </span>
                  <button
                    className={cn(button, "ml-auto px-1 text-zinc-400")}
                    aria-label={"Add to " + col.title}
                    onClick={() => {
                      setStatus(col.id);
                      input.current?.focus();
                    }}
                  >
                    <Plus className="size-4" />
                  </button>
                </header>
                {items.length ? (
                  <div
                    className={cn(
                      list ? cn(panel, "overflow-hidden") : "grid gap-2.5",
                      focus && !list && "@xl:grid-cols-2 @5xl:grid-cols-3",
                    )}
                  >
                    {items.map((task) => (
                      <CompassTaskCard
                        key={task._id}
                        task={task}
                        today={today}
                        compact={list}
                        busy={pending.includes(task._id)}
                        dragging={dragId === task._id}
                        drag={drag}
                        open={() => open(task)}
                        move={(next) => void change(task, next)}
                      />
                    ))}
                  </div>
                ) : (
                  <button
                    onClick={() => {
                      setStatus(col.id);
                      input.current?.focus();
                    }}
                    className="flex min-h-20 w-full items-center justify-center gap-1 rounded-xl border border-dashed border-zinc-700 text-sm text-zinc-400 hover:border-accent hover:text-zinc-100"
                  >
                    <Plus className="size-4" />
                    {dragId ? "Drop here" : "Add a task"}
                  </button>
                )}
              </section>
            );
          })}
        </div>
      )}
      {dragId &&
        createPortal(
          <div
            onDragOver={(e) => {
              e.preventDefault();
              hover("delete");
            }}
            onDrop={(e) => drop(e, "delete")}
            className={cn(
              "fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-danger bg-(--surface) px-8 py-5 text-danger shadow-lg",
              over === "delete" && "ring-2 ring-danger",
            )}
          >
            <Trash2 className="size-4" />
            Drop to delete
          </div>,
          document.body,
        )}
      {workspace &&
        createPortal(
          <WorkspaceModal
            key={workspace._id}
            task={workspace}
            onClose={() => open(null)}
            onUpdate={replace}
            onDelete={(task) => {
              open(null);
              confirm(task);
            }}
          />,
          document.body,
        )}
      {deleting &&
        createPortal(
          <ConfirmDialog
            isOpen
            title="Delete task?"
            description={
              "This permanently removes “" +
              deleting.payload.title +
              "” and its checklist and notes."
            }
            confirmLabel="Delete task"
            onClose={() => confirm(null)}
            onConfirm={() => void change(deleting, "delete")}
          />,
          document.body,
        )}
    </section>
  );
}
