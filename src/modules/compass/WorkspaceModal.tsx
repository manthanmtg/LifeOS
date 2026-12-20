"use client";
import { useState, useRef } from "react";
import {
  Check,
  ChevronUp,
  ChevronDown,
  ClipboardList,
  Compass,
  ListChecks,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useDialogAccessibility } from "@/components/ui/Dialog";
import { trackEvent } from "@/lib/analytics";
import { cn } from "@/lib/utils";
import { Activity, Description } from "./components/Notes";
import TaskProperties from "./components/TaskProperties";
import CompassSubtaskModal from "./components/CompassSubtaskModal";
import { button, field, panel, primary, type Payload } from "./board";
import { useWorkspace } from "./useWorkspace";
import type { CompassTask } from "./types";

type Step = Payload["checklist"][number];
interface Props {
  task: CompassTask;
  onUpdate: (task: CompassTask) => void;
  onClose: () => void;
  onDelete?: (task: CompassTask) => void;
}
export default function WorkspaceModal({
  task,
  onUpdate,
  onClose,
  onDelete,
}: Props) {
  const {
    payload: p,
    update,
    close,
    closing,
    state,
    retry,
  } = useWorkspace(task, onUpdate, onClose);
  const closeButton = useRef<HTMLButtonElement>(null);
  const dialog = useDialogAccessibility({
    isOpen: true,
    onClose: () => close(),
    initialFocusRef: closeButton,
  });
  const [selected, select] = useState<Step | null>(null);
  const [importing, showImport] = useState(false);
  const [entry, setEntry] = useState("");
  const nested = importing || !!selected;
  const checklist = p.checklist;
  const count = checklist.filter((s) => s.completed).length;
  const invalid = !p.title.trim() || checklist.some((s) => !s.text.trim());
  function add(lines: string[]) {
    update({
      checklist: [
        ...checklist,
        ...lines.map((text) => ({
          id: crypto.randomUUID(),
          text,
          completed: false,
          comments: [],
        })),
      ],
    });
  }
  function move(i: number, delta: number) {
    const copy = checklist.slice();
    const [item] = copy.splice(i, 1);
    copy.splice(i + delta, 0, item);
    update({ checklist: copy });
  }
  function replace(item: Step) {
    if (checklist.find((s) => s.id === item.id)?.completed !== item.completed)
      void trackEvent({
        module: "compass",
        action: "toggle_checklist",
        metadata: { completed: item.completed, task_id: task._id },
      });
    update({ checklist: checklist.map((c) => (c.id === item.id ? item : c)) });
  }
  return (
    <div className="fixed inset-0 z-[110] grid place-items-center bg-(--ink-panel)/55 p-1.5 text-zinc-50 sm:p-6">
      <div
        role="dialog"
        ref={dialog}
        aria-label={p.title + " workspace"}
        aria-modal="true"
        aria-hidden={nested || undefined}
        inert={nested}
        tabIndex={-1}
        className={cn(
          panel,
          "flex max-h-[96dvh] w-full max-w-5xl flex-col overflow-hidden sm:max-h-[92dvh]",
        )}
      >
        <header className="flex items-center gap-2 bg-(--ink-panel) px-3 py-2 text-(--ink-text) sm:px-5">
          <Compass className="size-5 text-(--ink-chart)" />
          <h2 className="mr-auto text-sm font-semibold">
            Compass <span className="hidden sm:inline">/ Task details</span>
          </h2>
          <span
            role="status"
            className="inline-flex items-center gap-1 text-xs text-(--ink-text)/85"
          >
            {state === "Saved" && (
              <Check className="size-4 text-(--ink-chart)" />
            )}
            {state}
          </span>
          <button
            aria-label="Close task workspace"
            ref={closeButton}
            disabled={closing}
            className="grid size-11 place-items-center rounded-xl hover:bg-(--ink-text)/10"
            onClick={() => close()}
          >
            <X className="size-5" />
          </button>
        </header>
        {state === "Save failed" && (
          <div
            className="flex flex-wrap items-center gap-1 bg-danger/10 px-4 py-1 text-sm"
            role="alert"
          >
            <span className="mr-auto">
              {invalid
                ? "Enter a title for the task and each checklist item."
                : "Changes haven’t been saved."}
            </span>
            <button className={button} onClick={onClose}>
              Discard changes
            </button>
            <button
              className={button}
              disabled={invalid}
              onClick={() => void retry()}
            >
              Retry
            </button>
          </div>
        )}
        <div
          className="min-h-0 space-y-5 overflow-y-auto overscroll-contain p-4 sm:p-6"
          inert={closing}
        >
          <input
            className="w-full border-b border-zinc-800 bg-transparent pb-3 text-xl font-semibold tracking-tight sm:text-2xl"
            placeholder="Task title"
            aria-label="Task title"
            value={p.title}
            maxLength={200}
            onChange={(e) => update({ title: e.target.value })}
          />
          <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
            <div className="min-w-0 space-y-6">
              <Description item={p} update={update} />
              <section>
                <header className="flex items-center gap-2">
                  <ListChecks className="size-4 text-zinc-400" />
                  <h3 className="font-semibold">Checklist</h3>
                  <span className="mr-auto text-xs text-zinc-400">
                    {count}/{checklist.length}
                  </span>
                  <button
                    aria-label="Open bulk import items panel"
                    className={button}
                    onClick={() => showImport(true)}
                  >
                    <ClipboardList className="size-4" />
                    Import
                  </button>
                </header>
                {!!checklist.length && (
                  <div className="my-2 h-1 overflow-hidden rounded bg-zinc-800">
                    <div
                      className="h-full bg-success"
                      style={{ width: (count / checklist.length) * 100 + "%" }}
                    />
                  </div>
                )}
                <ul className="divide-y divide-zinc-800">
                  {checklist.map((c, i) => (
                    <li key={c.id} className="flex items-center gap-0.5 py-1">
                      <button
                        aria-pressed={c.completed}
                        aria-label={
                          "Toggle checklist item " + c.text + " complete"
                        }
                        className={cn(button, "px-1")}
                        onClick={() =>
                          replace({ ...c, completed: !c.completed })
                        }
                      >
                        <span
                          className={cn(
                            "grid size-5 place-items-center rounded-md border border-zinc-600",
                            c.completed &&
                              "border-success bg-success/15 text-success",
                          )}
                        >
                          {c.completed && <Check className="size-4" />}
                        </span>
                      </button>
                      <button
                        aria-label={"Open details for checklist item " + c.text}
                        className={cn(
                          "min-h-11 min-w-0 flex-1 py-1 text-left text-sm [overflow-wrap:anywhere] hover:underline",
                          c.completed && "text-zinc-400 line-through",
                        )}
                        onClick={() => select(c)}
                      >
                        {c.text || "Untitled item"}
                        {(c.description || c.comments.length > 0) && (
                          <span className="block text-xs text-zinc-400">
                            View notes
                          </span>
                        )}
                      </button>
                      <div className="grid grid-cols-2 items-center sm:flex">
                        <button
                          aria-label={"Move checklist item " + c.text + " up"}
                          className={cn(button, "px-0")}
                          disabled={!i}
                          onClick={() => move(i, -1)}
                        >
                          <ChevronUp className="size-4" />
                        </button>
                        <button
                          aria-label={"Move checklist item " + c.text + " down"}
                          className={cn(button, "px-0")}
                          disabled={i === checklist.length - 1}
                          onClick={() => move(i, 1)}
                        >
                          <ChevronDown className="size-4" />
                        </button>
                      </div>
                      <button
                        aria-label={"Remove checklist item " + c.text}
                        className={cn(button, "px-0 hover:text-danger")}
                        onClick={() =>
                          update({
                            checklist: checklist.filter((s) => s.id !== c.id),
                          })
                        }
                      >
                        <X className="size-4" />
                      </button>
                    </li>
                  ))}
                </ul>
                <form
                  className="mt-2 flex gap-1"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (entry.trim()) {
                      add([entry.trim()]);
                      setEntry("");
                    }
                  }}
                >
                  <input
                    aria-label="New checklist item"
                    placeholder="Add an item..."
                    maxLength={200}
                    value={entry}
                    onChange={(e) => setEntry(e.target.value)}
                    className={field}
                  />
                  <button
                    aria-label="Add checklist item"
                    disabled={!entry.trim()}
                    className={button}
                  >
                    <Plus className="size-4" />
                  </button>
                </form>
              </section>
              <Activity item={p} update={update} />
            </div>
            <TaskProperties
              item={p}
              update={update}
              status={(status) => {
                update({ status });
                void trackEvent({
                  module: "compass",
                  action: "update_status",
                  label: status,
                  metadata: { task_id: task._id },
                });
              }}
            />
          </div>
        </div>
        <footer className="flex items-center justify-between border-t border-zinc-800 px-4 py-2 sm:px-6">
          {onDelete && (
            <button
              className={cn(button, "text-danger")}
              disabled={closing}
              onClick={() => close(onDelete)}
            >
              <Trash2 className="size-4" />
              Delete task
            </button>
          )}
          <button
            className={cn(primary, "ml-auto")}
            disabled={closing}
            onClick={() => close()}
          >
            Save &amp; close
          </button>
        </footer>
      </div>
      {importing && <ImportSteps close={() => showImport(false)} add={add} />}
      {selected && (
        <CompassSubtaskModal
          subtask={selected}
          onClose={() => select(null)}
          onUpdate={(next) => {
            select(next);
            replace(next);
          }}
        />
      )}
    </div>
  );
}

function ImportSteps({
  add,
  close,
}: {
  add: (steps: string[]) => void;
  close: () => void;
}) {
  const [text, write] = useState("");
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const invalid = lines.some((line) => line.length > 200);
  const input = useRef<HTMLTextAreaElement>(null);
  const dialog = useDialogAccessibility({
    isOpen: true,
    onClose: close,
    initialFocusRef: input,
  });
  return (
    <div className="fixed inset-0 z-[120] grid place-items-center bg-(--ink-panel)/60 p-3">
      <div
        role="dialog"
        ref={dialog}
        aria-modal="true"
        aria-label="Bulk import checklist"
        className={cn(
          panel,
          "max-h-[90dvh] w-full max-w-lg space-y-4 overflow-auto p-5",
        )}
      >
        <h3 className="text-lg font-semibold">Import checklist</h3>
        <label className="grid gap-2 text-sm">
          Paste one item per line
          <textarea
            ref={input}
            className={cn(field, "h-52 py-3")}
            value={text}
            onChange={(e) => write(e.target.value)}
          />
        </label>
        {invalid && (
          <p role="alert" className="text-sm text-danger">
            Keep each line to 200 characters or fewer.
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button className={button} onClick={close}>
            Cancel
          </button>
          <button
            className={primary}
            disabled={invalid || !lines.length}
            onClick={() => {
              add(lines);
              close();
            }}
          >
            Import {lines.length} {lines.length === 1 ? "item" : "items"}
          </button>
        </div>
      </div>
    </div>
  );
}
