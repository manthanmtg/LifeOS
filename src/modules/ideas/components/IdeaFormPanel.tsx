"use client";

import { Lightbulb, X } from "lucide-react";
import { useRef } from "react";
import Dialog from "@/components/ui/Dialog";
import { button, primary, field, label, pair } from "../ui";
import { cn } from "@/lib/utils";
import {
  IDEA_STATUS_LABELS,
  type IdeaBoardStatus,
  type IdeaPriority,
} from "../shared";

const STATUSES = ["raw", "exploring", "archived"] as const;
const PRIORITIES = ["high", "medium", "low"] as const;

interface IdeaFormPanelProps {
  editingId: string | null;
  title: string;
  setTitle: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
  notes: string;
  setNotes: (v: string) => void;
  category: string;
  setCategory: (v: string) => void;
  status: IdeaBoardStatus;
  setStatus: (v: IdeaBoardStatus) => void;
  priority: IdeaPriority;
  setPriority: (v: IdeaPriority) => void;
  tagsInput: string;
  setTagsInput: (v: string) => void;
  isSubmitting: boolean;
  formError: string;
  categories: string[];
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
}

export default function IdeaFormPanel({
  editingId,
  title,
  setTitle,
  description,
  setDescription,
  notes,
  setNotes,
  category,
  setCategory,
  status,
  setStatus,
  priority,
  setPriority,
  tagsInput,
  setTagsInput,
  isSubmitting,
  formError,
  categories,
  onSubmit,
  onCancel,
}: IdeaFormPanelProps) {
  const focus = useRef<HTMLInputElement>(null);
  return (
    <Dialog
      isOpen
      initialFocusRef={focus}
      aria-labelledby="idea-title"
      onClose={() => {
        if (!isSubmitting) onCancel();
      }}
      className="max-w-xl rounded-2xl bg-(--surface) text-zinc-50"
    >
      <form
        onSubmit={onSubmit}
        className="flex max-h-[calc(100dvh-3rem)] flex-col"
      >
        <header className="flex shrink-0 items-center gap-2 bg-(--ink-panel) px-4 py-2 text-(--ink-text) sm:px-6">
          <Lightbulb className="size-5 text-(--ink-chart)" />
          <h2 className="mr-auto text-lg font-semibold" id="idea-title">
            {editingId ? "Edit idea" : "New idea"}
          </h2>
          <button
            className="grid size-11 place-items-center rounded-xl hover:bg-(--ink-text)/10"
            disabled={isSubmitting}
            type="button"
            onClick={onCancel}
            aria-label="Close form"
          >
            <X className="size-5" />
          </button>
        </header>
        <div className="space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
          <label className={label}>
            Title
            <input
              className={field}
              ref={focus}
              required
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Give your idea a name"
            />
          </label>
          <label className={label}>
            Description
            <textarea
              className={cn(field, "py-2")}
              rows={2}
              value={description}
              maxLength={1000}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What would this make possible?"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className={label}>
              Status
              <select
                value={status}
                className={field}
                onChange={(e) => setStatus(e.target.value as IdeaBoardStatus)}
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {IDEA_STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </label>
            <label className={label}>
              Priority
              <select
                value={priority}
                className={cn(field, "capitalize")}
                onChange={(e) => setPriority(e.target.value as IdeaPriority)}
              >
                {PRIORITIES.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className={pair}>
            <label className={label}>
              Category
              <input
                list="idea-categories"
                className={field}
                maxLength={50}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Choose or type a category"
              />
            </label>
            <div>
              <label className={label}>
                Tags
                <input
                  className={field}
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  aria-describedby="idea-tags-help"
                  placeholder="Design, research"
                />
              </label>
              <p id="idea-tags-help" className="mt-1 text-xs text-zinc-400">
                Separate tags with commas.
              </p>
            </div>
          </div>
          <datalist id="idea-categories">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <label className={label}>
            Notes
            <textarea
              className={cn(field, "py-2")}
              rows={4}
              maxLength={5000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Questions, references or next steps"
            />
          </label>
        </div>
        <footer className="shrink-0 border-t border-zinc-800 p-3">
          {formError && (
            <p
              role="alert"
              className="mb-2 rounded-xl bg-danger/10 p-2 text-sm"
            >
              {formError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className={button}
              onClick={onCancel}
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button className={primary} disabled={isSubmitting}>
              {isSubmitting
                ? "Saving…"
                : editingId
                  ? "Save changes"
                  : "Save idea"}
            </button>
          </div>
        </footer>
      </form>
    </Dialog>
  );
}
