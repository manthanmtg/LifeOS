"use client";
import { useRef, useState } from "react";
import { Lock, X } from "lucide-react";
import Dialog from "@/components/ui/Dialog";
import { cn } from "@/lib/utils";
import { parseTags, type Details } from "./library";
import { field, label, button, primary } from "./ui";
import { choices, templates, type Template } from "./Starters";
import { COLOR_LABELS, type ColorLabel } from "./utils";

export default function BoardDialog({
  source,
  starter = "blank",
  save,
  close,
}: {
  source?: Details;
  starter?: Template;
  save: (details: Details, template: Template) => Promise<void>;
  close: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [error, fail] = useState("");
  const [saving, pending] = useState(false);
  const [color, choose] = useState<ColorLabel>(source?.color_label ?? "none");
  const [template, select] = useState(starter);
  return (
    <Dialog
      isOpen
      aria-labelledby="board-form-title"
      initialFocusRef={input}
      onClose={() => {
        if (!saving) close();
      }}
      className="max-w-lg rounded-2xl bg-(--surface) text-zinc-50"
    >
      <form
        className="flex max-h-[calc(100dvh-3rem)] flex-col"
        onSubmit={async (e) => {
          e.preventDefault();
          if (saving) return;
          const data = new FormData(e.currentTarget);
          const name = String(data.get("name")).trim(),
            tags = parseTags(String(data.get("tags")));
          if (!name) return fail("Give your board a name.");
          if (tags.length > 20 || tags.some((t) => t.length > 50))
            return fail("Use up to 20 tags of 50 characters each.");
          pending(true);
          fail("");
          try {
            await save(
              {
                name,
                description: String(data.get("description")).trim(),
                tags,
                color_label: color,
              },
              template,
            );
            close();
          } catch {
            fail("Couldn’t save this board. Please try again.");
            pending(false);
          }
        }}
      >
        <header className="flex items-center justify-between gap-2 border-b border-zinc-800 px-5 py-3">
          <h2 id="board-form-title" className="text-xl font-semibold">
            {source ? "Edit board details" : "New whiteboard"}
          </h2>
          <button
            type="button"
            disabled={saving}
            className={button}
            aria-label="Close form"
            onClick={close}
          >
            <X className="size-5" />
          </button>
        </header>
        <div className="space-y-4 overflow-auto overscroll-contain p-5">
          <label className={label}>
            Board name
            <input
              ref={input}
              required
              name="name"
              maxLength={100}
              defaultValue={source?.name}
              placeholder="e.g. Garden layout"
              className={field}
            />
          </label>
          {!source && (
            <label className={label}>
              Starting point
              <select
                className={field}
                value={template}
                onChange={(e) => select(e.target.value as Template)}
              >
                {choices.map((k) => (
                  <option value={k} key={k}>
                    {templates[k]}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className={label}>
            Description
            <textarea
              name="description"
              rows={2}
              maxLength={1000}
              defaultValue={source?.description}
              className={cn(field, "py-2")}
              placeholder="What are you working on?"
            />
          </label>
          <label className={label}>
            Tags
            <input
              name="tags"
              defaultValue={source?.tags.join(", ")}
              className={field}
              placeholder="Separate tags with commas"
            />
          </label>
          <fieldset>
            <legend className="text-sm font-medium">Color label</legend>
            <div className="mt-1 flex flex-wrap gap-1">
              {COLOR_LABELS.map((c) => (
                <button
                  type="button"
                  key={c.value}
                  aria-label={c.label}
                  title={c.label}
                  aria-pressed={color === c.value}
                  className={cn(
                    button,
                    "px-2",
                    color === c.value && "bg-zinc-800 ring-1 ring-accent",
                  )}
                  onClick={() => choose(c.value)}
                >
                  {c.value === "none" ? (
                    <X className="size-4" />
                  ) : (
                    <span className={cn("size-4 rounded-full", c.dot)} />
                  )}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
        <footer className="shrink-0 border-t border-zinc-800 p-4">
          {error && (
            <p role="alert" className="mb-2 text-sm text-danger">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-end gap-1">
            {!source && (
              <span className="mr-auto flex items-center gap-1 text-xs text-zinc-400">
                <Lock className="size-3.5" />
                Private
              </span>
            )}
            <button
              type="button"
              className={button}
              disabled={saving}
              onClick={close}
            >
              Cancel
            </button>
            <button className={primary} disabled={saving}>
              {saving ? "Saving…" : source ? "Save changes" : "Create board"}
            </button>
          </div>
        </footer>
      </form>
    </Dialog>
  );
}
