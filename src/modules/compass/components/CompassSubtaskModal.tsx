"use client";
import { useRef } from "react";
import { ListChecks, X } from "lucide-react";
import { useDialogAccessibility } from "@/components/ui/Dialog";
import { cn } from "@/lib/utils";
import { Activity, Description } from "./Notes";
import { button, panel, primary, type Payload } from "../board";

type Subtask = Payload["checklist"][number];
interface Props {
  subtask: Subtask;
  onClose: () => void;
  onUpdate: (subtask: Subtask) => void;
}
export default function CompassSubtaskModal({
  subtask,
  onUpdate,
  onClose,
}: Props) {
  const initialFocusRef = useRef<HTMLButtonElement>(null);
  const ref = useDialogAccessibility({
    isOpen: true,
    onClose,
    initialFocusRef,
  });
  const update = (patch: Partial<Subtask>) =>
    onUpdate({ ...subtask, ...patch });
  return (
    <div className="fixed inset-0 z-[120] grid place-items-center bg-(--ink-panel)/60 p-2 sm:p-6">
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={subtask.text + " details"}
        tabIndex={-1}
        className={cn(
          panel,
          "flex max-h-[94dvh] w-full max-w-xl flex-col overflow-hidden text-zinc-50",
        )}
      >
        <header className="flex items-center gap-2 bg-(--ink-panel) px-4 py-2 font-semibold text-(--ink-text)">
          <ListChecks className="size-5 text-(--ink-chart)" />
          Checklist item
          <button
            className="ml-auto grid size-11 place-items-center rounded-lg hover:bg-(--ink-text)/10"
            ref={initialFocusRef}
            aria-label="Close subtask details"
            onClick={onClose}
          >
            <X className="size-5" />
          </button>
        </header>
        <div className="space-y-6 overflow-y-auto overscroll-contain p-5">
          <input
            aria-label="Subtask title"
            className="w-full border-b border-zinc-800 bg-transparent pb-2 text-xl font-semibold"
            maxLength={200}
            value={subtask.text}
            onChange={(e) => update({ text: e.target.value })}
            placeholder="Subtask title"
          />
          {!subtask.text.trim() && (
            <p role="alert" className="text-sm text-danger">
              Enter a checklist item title to save.
            </p>
          )}
          <Description subtask item={subtask} update={update} />
          <Activity subtask item={subtask} update={update} />
        </div>
        <footer className="flex items-center justify-end gap-2 border-t border-zinc-800 p-3">
          <button className={button} onClick={onClose}>
            Back to task
          </button>
          <button
            className={primary}
            onClick={() => update({ completed: !subtask.completed })}
          >
            {subtask.completed ? "Re-open Subtask" : "Complete Subtask"}
          </button>
        </footer>
      </div>
    </div>
  );
}
