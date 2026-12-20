"use client";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BriefcaseBusiness, Lightbulb, Pencil, Trash2, X } from "lucide-react";
import { useDialogAccessibility } from "@/components/ui/Dialog";
import { cn } from "@/lib/utils";
import {
  formatIdeaTimestamp,
  IDEA_STATUS_LABELS,
  type IdeaRecord,
} from "./shared";
import { button, panel, primary } from "./ui";

interface Props {
  idea: IdeaRecord | null;
  isOpen: boolean;
  onClose: () => void;
  admin?: {
    edit: () => void;
    remove: () => void;
    promote: () => void;
    busy: boolean;
  };
}
export default function IdeaDetailsModal({
  idea,
  isOpen,
  onClose,
  admin,
}: Props) {
  const first = useRef<HTMLButtonElement>(null);
  const [mark, setMark] = useState(false);
  const touch = useRef<number | null>(null);
  const ref = useDialogAccessibility({
    isOpen: isOpen && !!idea,
    onClose,
    initialFocusRef: first,
  });
  if (!isOpen || !idea || typeof document === "undefined") return null;
  const p = idea.payload;
  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-end justify-center bg-(--ink-panel)/55 text-zinc-50 sm:items-center sm:p-6">
      <button
        type="button"
        tabIndex={-1}
        className="absolute inset-0"
        aria-label="Close idea details"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="idea-name"
        ref={ref}
        className={cn(
          panel,
          "relative flex max-h-[93dvh] w-full max-w-xl flex-col overflow-hidden max-sm:rounded-b-none",
        )}
      >
        <header
          onTouchStart={(e) => {
            touch.current = e.touches[0].clientY;
          }}
          onTouchEnd={(e) => {
            if (
              touch.current !== null &&
              e.changedTouches[0].clientY - touch.current > 85
            )
              onClose();
            touch.current = null;
          }}
          className="flex shrink-0 items-center gap-2 bg-(--ink-panel) px-5 py-3 text-sm font-medium text-(--ink-text)"
        >
          <Lightbulb className="size-5 text-(--ink-chart)" />
          <span className="truncate">{p.category || "Idea"}</span>·{" "}
          {IDEA_STATUS_LABELS[p.status]}
          <button
            className="ml-auto grid size-11 shrink-0 place-items-center rounded-xl hover:bg-(--ink-text)/10"
            aria-label={"Close details for " + p.title}
            onClick={onClose}
            ref={first}
          >
            <X className="size-5" />
          </button>
        </header>
        <div className="space-y-4 overflow-y-auto overscroll-contain p-5 [overflow-wrap:anywhere] sm:p-6">
          <h2 id="idea-name" className="text-2xl font-semibold tracking-tight">
            {p.title}
          </h2>
          {p.description && (
            <p className="whitespace-pre-wrap leading-relaxed text-zinc-200">
              {p.description}
            </p>
          )}
          {p.notes && (
            <section className="space-y-2 rounded-xl bg-zinc-900/70 p-4">
              <h3 className="text-sm font-semibold">Notes</h3>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-300">
                {p.notes}
              </p>
            </section>
          )}
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-lg border border-zinc-700 px-2 py-1 capitalize">
              {p.priority} priority
            </span>
            {p.tags.map((t, i) => (
              <span key={i} className="rounded-lg bg-accent/10 px-2 py-1">
                {t}
              </span>
            ))}
          </div>
          <div className="space-y-1 text-xs text-zinc-400">
            <p>Created {formatIdeaTimestamp(idea.created_at)}</p>
            {idea.updated_at && (
              <p>Updated {formatIdeaTimestamp(idea.updated_at)}</p>
            )}
            {p.promoted_to_portfolio && (
              <p>Marked for portfolio {formatIdeaTimestamp(p.promoted_at)}</p>
            )}
          </div>
        </div>
        {admin && (
          <footer className="shrink-0 border-t border-zinc-800 p-3">
            {mark ? (
              <>
                <p className="p-2 text-sm">
                  Mark this idea for your portfolio and archive it? This won’t
                  publish anything.
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    className={button}
                    disabled={admin.busy}
                    onClick={() => setMark(false)}
                  >
                    Cancel
                  </button>
                  <button
                    className={primary}
                    disabled={admin.busy}
                    onClick={admin.promote}
                  >
                    Mark &amp; archive
                  </button>
                </div>
              </>
            ) : (
              <div className="flex flex-wrap items-center gap-1">
                <button
                  aria-label="Delete idea"
                  title="Delete idea"
                  className={cn(button, "mr-auto text-danger")}
                  disabled={admin.busy}
                  onClick={admin.remove}
                >
                  <Trash2 className="size-4" />
                </button>
                {!p.promoted_to_portfolio && (
                  <button
                    className={cn(button, "px-2")}
                    disabled={admin.busy}
                    onClick={() => setMark(true)}
                  >
                    <BriefcaseBusiness className="size-4" />
                    Mark for portfolio
                  </button>
                )}
                <button
                  className={primary}
                  disabled={admin.busy}
                  onClick={admin.edit}
                >
                  <Pencil className="size-4" />
                  Edit
                </button>
              </div>
            )}
          </footer>
        )}
      </div>
    </div>,
    document.body,
  );
}
