"use client";
import { useRef, useState, type FormEvent } from "react";
import {
  CalendarDays,
  ChevronDown,
  CornerDownLeft,
  Flag,
  Plus,
  X,
} from "lucide-react";
import { dateLabel, priorities, todayKey } from "../tasks";
import type { TodoPriority } from "../types";
interface Props {
  loading?: boolean;
  onAdd: (title: string, priority: TodoPriority, due?: string) => Promise<void>;
  isSaving: boolean;
}
export default function QuickAddTodo({ onAdd, isSaving, loading }: Props) {
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<TodoPriority>("medium");
  const [due, setDue] = useState("");
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (loading || isSaving || !title.trim()) return;
    setError("");
    try {
      if (due) await onAdd(title.trim(), priority, new Date(due).toISOString());
      else await onAdd(title.trim(), priority);
      setTitle("");
      setPriority("medium");
      setDue("");
      input.current?.focus();
    } catch {
      setError("Couldn’t add this task. Your draft is here to retry.");
    }
  }
  const choice =
    "relative inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl border border-(--ink-text)/15 px-2 text-sm font-medium hover:bg-(--ink-text)/10 focus-within:ring-2 focus-within:ring-(--ink-chart) sm:px-3";
  return (
    <div>
      <form
        className="rounded-2xl bg-(--ink-panel) p-3 text-(--ink-text) shadow-sm focus-within:ring-2 focus-within:ring-accent/50 sm:p-4"
        onSubmit={submit}
      >
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:flex sm:gap-3">
          <div className="relative flex min-w-0 flex-1 items-center gap-2">
            <Plus className="ml-1 size-5 shrink-0 text-(--ink-chart)" />
            <input
              ref={input}
              aria-label="Task title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Add a task…"
              maxLength={200}
              readOnly={isSaving}
              className="min-h-11 min-w-0 flex-1 bg-transparent text-base text-(--ink-text) placeholder:text-(--ink-text)/75 focus:outline-none"
            />
          </div>
          <div
            role="group"
            aria-label="Set task priority and date"
            className="col-span-2 flex w-full items-center gap-2 sm:w-auto"
          >
            <label className={choice}>
              <CalendarDays className="size-4 shrink-0" />
              <span className="truncate">
                {due ? dateLabel(due, todayKey()) : "Due date"}
              </span>
              <input
                type="date"
                aria-label="Quick due date"
                value={due}
                max="9999-12-31"
                onChange={(e) => setDue(e.target.value)}
                disabled={isSaving}
                className="absolute inset-0 size-full cursor-pointer opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:size-full [&::-webkit-calendar-picker-indicator]:cursor-pointer"
              />
            </label>
            {due && (
              <button
                type="button"
                disabled={isSaving}
                aria-label="Remove due date"
                onClick={() => setDue("")}
                className="grid min-h-11 min-w-8 place-items-center rounded-lg hover:bg-(--ink-text)/10"
              >
                <X className="size-4" />
              </button>
            )}
            <label className={choice}>
              <Flag className="size-4 shrink-0" />
              {priorities[priority]}
              <ChevronDown className="size-3" />
              <select
                aria-label="Quick priority"
                value={priority}
                disabled={isSaving}
                onChange={(e) => setPriority(e.target.value as TodoPriority)}
                className="absolute inset-0 size-full cursor-pointer opacity-0"
              >
                {Object.entries(priorities).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button
            type="submit"
            aria-label={isSaving ? "Adding task" : "Add task"}
            disabled={loading || isSaving || !title.trim()}
            className="col-start-2 row-start-1 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-(--ink-chart) px-3 text-sm font-semibold text-(--ink-panel) transition-opacity hover:opacity-90 disabled:opacity-60 sm:px-4"
          >
            {isSaving ? "Adding…" : "Add"}
            <CornerDownLeft className="hidden size-4 sm:block" />
          </button>
        </div>
      </form>
      {error && (
        <p className="mt-2 text-sm text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
