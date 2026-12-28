"use client";
import { useEffect, useMemo, useState } from "react";
import {
  History,
  ListChecks,
  Plus,
  Search,
  SlidersHorizontal,
  Wrench,
  X,
} from "lucide-react";
import { AdminModuleSkeleton } from "@/components/ui/Skeletons";
import { cn } from "@/lib/utils";
import { PRIORITIES, CATEGORIES, type MaintenanceTask } from "./types";
import { capitalize } from "./helpers";
import {
  categoryName,
  dateLabel,
  defaultFilters,
  filterTasks,
  schedule,
  statuses,
  todayKey,
  type Action,
  type Filter,
  type Filters,
} from "./schedule";
import { button, field, panel, primary } from "./components/MaintenanceUI";
import Overview from "./components/Overview";
import TaskDialog from "./components/TaskDialog";
import { columns, TaskCard, ServiceLog } from "./components/TaskCard";

export default function MaintenanceAdminView() {
  const [tasks, setTasks] = useState<MaintenanceTask[] | null>(null);
  const [attempt, retry] = useState(0);
  const [failed, setFailed] = useState(false);
  const [action, open] = useState<Action | null>(null);
  const [filters, setFilters] = useState(defaultFilters);
  const [more, toggle] = useState(false);
  const [today, refresh] = useState(todayKey);
  const [notice, notify] = useState("");
  const { history, status, query, category, priority, day } = filters;
  const extraFilterCount =
    Number(Boolean(category)) + Number(Boolean(priority));
  const filtered = !!(query || category || priority || day || status !== "all");
  const data = useMemo(() => schedule(tasks ?? [], today), [tasks, today]);
  const rows = useMemo(() => filterTasks(data.rows, filters), [data, filters]);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(
          "/api/content?module_type=maintenance_task",
          { signal: controller.signal },
        );
        const body = await response.json();
        if (!response.ok || !Array.isArray(body.data)) throw new Error();
        if (!controller.signal.aborted) setTasks(body.data);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt]);
  useEffect(() => {
    const id = window.setInterval(() => refresh(todayKey()), 60000);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => notify(""), 4000);
    return () => window.clearTimeout(id);
  }, [notice]);
  function saved(id: string, task?: MaintenanceTask) {
    setTasks((current) => {
      const rest = (current ?? []).filter((t) => t._id !== id);
      return task ? [task, ...rest] : rest;
    });
    if (action?.kind === "new" || (tasks?.length === 1 && !task))
      setFilters(defaultFilters);
    notify(
      !task
        ? "Task deleted"
        : action?.kind === "complete"
          ? "Service logged"
          : action?.kind === "new"
            ? "Task created"
            : "Changes saved",
    );
    open(null);
  }
  function apply(update: Partial<Filters>) {
    setFilters((current) => ({ ...current, ...update }));
  }
  function show(status: Filter, day = "") {
    setFilters({ ...defaultFilters, status, day });
  }
  if (!tasks && !failed) return <AdminModuleSkeleton />;
  return (
    <section className="@container space-y-3 sm:space-y-5 text-zinc-50">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-bold tracking-tight sm:text-3xl">
          Maintenance Log
        </h1>
        {tasks && (
          <button
            className={cn(primary, "px-3 sm:px-4")}
            onClick={() => open({ kind: "new" })}
          >
            <Plus className="size-4" />
            Add task
          </button>
        )}
      </header>
      {failed ? (
        <div className={cn(panel, "space-y-3 p-8 text-center")} role="alert">
          <p>Couldn&apos;t load your maintenance tasks. Please try again.</p>
          <button
            className={primary}
            aria-label="Retry loading maintenance tasks"
            onClick={() => {
              setFailed(false);
              retry((n) => n + 1);
            }}
          >
            Retry
          </button>
        </div>
      ) : !tasks?.length ? (
        <div
          className={cn(
            panel,
            "grid justify-items-center gap-3 p-10 text-center",
          )}
        >
          <span className="grid size-16 place-items-center rounded-2xl bg-(--ink-panel) text-(--ink-chart)">
            <Wrench className="size-7" />
          </span>
          <h2 className="text-xl font-semibold">No maintenance tasks yet</h2>
          <p className="max-w-sm text-sm text-zinc-400">
            Add a one-time repair or schedule routine work like changing filters
            and servicing appliances.
          </p>
        </div>
      ) : (
        <>
          <Overview data={data} today={today} day={day} show={show} />
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="group"
                aria-label="Maintenance view"
                className="flex gap-1 rounded-xl bg-zinc-800/60 p-1"
              >
                {(
                  [
                    ["Tasks", ListChecks, false],
                    ["Service log", History, true],
                  ] as const
                ).map(([name, Icon, log]) => (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={log === history}
                    onClick={() =>
                      setFilters({ ...defaultFilters, history: log })
                    }
                    className={cn(
                      button,
                      "min-h-10 rounded-lg px-2.5",
                      history === log &&
                        "bg-(--surface) text-zinc-50 shadow-sm hover:bg-(--surface)",
                    )}
                  >
                    <Icon className="size-4" />
                    {name}
                    {!log && (
                      <span className="text-xs text-zinc-400">
                        {tasks.length}
                      </span>
                    )}
                  </button>
                ))}
              </div>
              <div className="flex w-full flex-wrap items-center gap-2 @4xl:w-auto">
                <label className="relative min-w-0 flex-1 @4xl:w-52 @4xl:flex-none">
                  <Search
                    aria-hidden="true"
                    className="absolute top-3.5 left-3 size-4 text-zinc-400 max-[360px]:hidden"
                  />
                  <input
                    type="search"
                    aria-label={history ? "Search service log" : "Search tasks"}
                    placeholder={
                      history ? "Search services..." : "Search tasks..."
                    }
                    className={cn(field, "pl-9 max-[360px]:pl-2")}
                    value={query}
                    onChange={(e) => apply({ query: e.target.value })}
                  />
                </label>
                {!history && (
                  <select
                    aria-label="Filter status"
                    value={status}
                    className={cn(
                      field,
                      "w-auto max-w-28 px-1.5 text-sm sm:max-w-36",
                    )}
                    onChange={(e) =>
                      apply({ status: e.target.value as Filter, day: "" })
                    }
                  >
                    {Object.entries(statuses).map(([value, text]) => (
                      <option key={value} value={value}>
                        {text}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  className={cn(
                    button,
                    "relative border border-zinc-800 bg-(--surface) max-sm:size-11 max-sm:p-0",
                    (more || extraFilterCount > 0) &&
                      "border-accent/40 bg-accent/10",
                  )}
                  aria-expanded={more}
                  aria-controls={more ? "maintenance-filters-panel" : undefined}
                  onClick={() => toggle(!more)}
                >
                  <SlidersHorizontal aria-hidden="true" className="size-4" />
                  <span className="max-sm:sr-only">
                    Filters
                    {extraFilterCount > 0 && ` · ${extraFilterCount}`}
                  </span>
                  {extraFilterCount > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute -top-1 -right-1 grid size-4 place-items-center rounded-full bg-zinc-50 text-[10px] font-semibold leading-none text-zinc-950 ring-2 ring-(--surface) tabular-nums sm:hidden"
                    >
                      {extraFilterCount}
                    </span>
                  )}
                </button>
              </div>
            </div>
            {more && (
              <div
                id="maintenance-filters-panel"
                className="grid grid-cols-2 gap-2 sm:max-w-md"
              >
                <select
                  className={field}
                  aria-label="Filter category"
                  value={category}
                  onChange={(e) => apply({ category: e.target.value })}
                >
                  <option value="">All categories</option>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {categoryName(c)}
                    </option>
                  ))}
                </select>
                <select
                  className={field}
                  aria-label="Filter priority"
                  value={priority}
                  onChange={(e) => apply({ priority: e.target.value })}
                >
                  <option value="">All priorities</option>
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {capitalize(p)}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {(filtered || history) && (
              <div className="flex flex-wrap items-center justify-between gap-1 text-sm text-zinc-300">
                <span role="status" aria-live="polite" aria-atomic="true">
                  {history
                    ? data.monthCount +
                      (data.monthCount === 1 ? " service" : " services") +
                      " logged this month"
                    : rows.length +
                      " matching " +
                      (rows.length === 1 ? "task" : "tasks")}
                  {day && " · " + dateLabel(day)}
                </span>
                {filtered && (
                  <button
                    className={button}
                    onClick={() => setFilters({ ...defaultFilters, history })}
                  >
                    <X className="size-4" />
                    Clear filters
                  </button>
                )}
              </div>
            )}
            <div className={cn(panel, "overflow-hidden")}>
              {history ? (
                <ServiceLog rows={rows} query={query} open={open} />
              ) : rows.length ? (
                <>
                  <div
                    className={cn(
                      columns,
                      "hidden border-b border-zinc-800 bg-zinc-950/60 text-xs font-medium text-zinc-400 @4xl:grid",
                    )}
                  >
                    <span>Task & frequency</span>
                    <span>Priority</span>
                    <span>Schedule</span>
                    <span className="text-right">Actions</span>
                  </div>
                  <ul className="divide-y divide-zinc-800">
                    {rows.map((row) => (
                      <TaskCard key={row.task._id} row={row} open={open} />
                    ))}
                  </ul>
                </>
              ) : (
                <p className="p-10 text-center text-sm text-zinc-400">
                  No tasks match your filters
                </p>
              )}
            </div>
          </div>
        </>
      )}
      {action && (
        <TaskDialog
          key={action.kind}
          action={action}
          open={open}
          close={() => open(null)}
          saved={saved}
          today={today}
        />
      )}
      {notice && (
        <div
          role="status"
          className="pointer-events-none fixed bottom-6 left-1/2 z-40 -translate-x-1/2 rounded-xl bg-(--ink-panel) px-4 py-3 text-sm text-(--ink-text) shadow-lg"
        >
          {notice}
        </div>
      )}
    </section>
  );
}
