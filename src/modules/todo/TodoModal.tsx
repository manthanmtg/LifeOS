"use client";
import { useRef, useState, type FormEvent } from "react";
import { ListChecks, X } from "lucide-react";
import { cn } from "@/lib/utils";
import Dialog from "@/components/ui/Dialog";
import { priorities, taskDay } from "./tasks";
import type { TodoDocument, TodoPayload, TodoPriority } from "./types";

interface Props {
  todo?: TodoDocument;
  onClose: () => void;
  onSave: (payload: TodoPayload) => Promise<void> | void;
}
const field =
  "mt-1.5 block w-full min-w-0 rounded-xl border border-zinc-700 bg-(--surface) px-3 py-2.5 text-base font-normal text-zinc-50 focus:border-accent sm:text-sm [html:not(.light)_&]:scheme-dark";
export default function TodoModal({ todo, onClose, onSave }: Props) {
  const initial = useRef<HTMLInputElement>(null);
  const p = todo?.payload;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    const data = new FormData(e.currentTarget);
    const date = String(data.get("due"));
    const title = String(data.get("title")).trim();
    if (!title) {
      setError("Enter a task title.");
      initial.current?.focus();
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSave({
        ...p,
        title,
        notes: String(data.get("notes")).trim() || undefined,
        priority: data.get("priority") as TodoPriority,
        completed: p?.completed ?? false,
        due_date:
          date === taskDay(p?.due_date)
            ? p?.due_date
            : date
              ? new Date(date).toISOString()
              : undefined,
      });
    } catch {
      setError("Couldn’t save this task. Check the details and try again.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <Dialog
      isOpen
      onClose={() => {
        if (!saving) onClose();
      }}
      initialFocusRef={initial}
      aria-labelledby="todo-editor-title"
      closeOnBackdrop={false}
      className="max-w-lg rounded-2xl bg-(--surface) text-zinc-50"
    >
      <form
        onSubmit={submit}
        className="flex max-h-[calc(100dvh-3rem)] flex-col"
      >
        <header className="flex items-center gap-3 bg-(--ink-panel) px-5 py-3 text-(--ink-text)">
          <ListChecks className="size-5 text-(--ink-chart)" />
          <h2 id="todo-editor-title" className="flex-1 text-lg font-semibold">
            {todo ? "Edit task" : "New task"}
          </h2>
          <button
            type="button"
            className="grid size-11 place-items-center rounded-xl hover:bg-(--ink-text)/10"
            aria-label="Close modal"
            disabled={saving}
            onClick={onClose}
          >
            <X className="size-5" />
          </button>
        </header>
        <div className="space-y-4 overflow-y-auto overscroll-contain p-5 text-sm font-medium text-zinc-200">
          <label className="block">
            Task title
            <input
              ref={initial}
              className={field}
              name="title"
              maxLength={200}
              required
              defaultValue={p?.title}
              placeholder="What needs doing?"
            />
          </label>
          <div className="grid gap-3 min-[375px]:grid-cols-2">
            <label className="min-w-0">
              Due date
              <input
                type="date"
                name="due"
                className={cn(field, "min-h-11 max-sm:px-2")}
                defaultValue={taskDay(p?.due_date)}
                max="9999-12-31"
              />
            </label>
            <label>
              Priority
              <select
                className={cn(field, "min-h-11")}
                name="priority"
                defaultValue={p?.priority ?? "medium"}
              >
                {Object.entries(priorities).map(([key, text]) => (
                  <option key={key} value={key}>
                    {text}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="block">
            Notes
            <textarea
              className={field}
              name="notes"
              defaultValue={p?.notes}
              rows={4}
              maxLength={2000}
              placeholder="Add details or a link"
            />
          </label>
        </div>
        <footer className="shrink-0 border-t border-zinc-800 px-5 py-3">
          {error && (
            <p role="alert" className="mb-3 text-sm text-danger">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2 text-sm font-medium">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="min-h-11 rounded-xl px-4 hover:bg-zinc-800/60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-11 rounded-xl bg-zinc-50 px-4 font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-60"
            >
              {saving ? "Saving…" : todo ? "Save changes" : "Create task"}
            </button>
          </div>
        </footer>
      </form>
    </Dialog>
  );
}
