"use client";
import { useState } from "react";
import { Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import Dialog from "@/components/ui/Dialog";
import { normalizeIdeaCategories } from "../insights";
import { IDEA_STATUS_LABELS } from "../shared";
import { field, label, primary, button } from "../ui";

export interface Settings {
  defaultPriority: string;
  defaultStatus: string;
  categories: string[];
}
export default function IdeaSettingsPanel({
  settings,
  save,
  close,
  saving,
}: {
  settings: Settings;
  save: (s: Settings) => Promise<boolean>;
  close: () => void;
  saving: boolean;
}) {
  const [values, change] = useState(settings);
  const [entry, type] = useState("");
  const [error, fail] = useState(false);
  const categories = normalizeIdeaCategories([...values.categories, entry]);
  function add() {
    change({ ...values, categories });
    type("");
  }
  return (
    <Dialog
      isOpen
      aria-label="Idea settings"
      onClose={() => {
        if (!saving) close();
      }}
      className="max-w-md rounded-2xl bg-(--surface) text-zinc-50"
    >
      <div className="max-h-[85dvh] space-y-5 overflow-y-auto p-5">
        <h2 className="text-xl font-semibold">Idea settings</h2>
        <div className="grid grid-cols-2 gap-3">
          <label className={label}>
            Default status
            <select
              className={field}
              value={values.defaultStatus}
              onChange={(e) =>
                change({ ...values, defaultStatus: e.target.value })
              }
            >
              {Object.entries(IDEA_STATUS_LABELS).map(([v, t]) => (
                <option key={v} value={v}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Default priority
            <select
              className={field}
              value={values.defaultPriority}
              onChange={(e) =>
                change({ ...values, defaultPriority: e.target.value })
              }
            >
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </label>
        </div>
        <div className="space-y-2">
          <h3 className="text-sm font-medium">Suggested categories</h3>
          <div className="flex flex-wrap gap-1">
            {values.categories.map((t) => (
              <button
                key={t}
                className={cn(button, "min-w-0 bg-accent/10")}
                aria-label={"Remove " + t}
                onClick={() =>
                  change({
                    ...values,
                    categories: values.categories.filter((c) => c !== t),
                  })
                }
              >
                <span className="truncate">{t}</span>
                <X className="size-4 shrink-0" />
              </button>
            ))}
          </div>
          <div className="flex gap-1">
            <input
              aria-label="New category"
              maxLength={50}
              className={field}
              placeholder="Add a category"
              value={entry}
              onChange={(e) => type(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") add();
              }}
            />
            <button aria-label="Add category" className={button} onClick={add}>
              <Plus className="size-4" />
            </button>
          </div>
        </div>
        {error && <p role="alert">Couldn’t save settings. Please try again.</p>}
        <footer className="flex justify-end gap-2">
          <button className={button} disabled={saving} onClick={close}>
            Cancel
          </button>
          <button
            className={primary}
            disabled={saving}
            onClick={async () => {
              if (await save({ ...values, categories })) close();
              else fail(true);
            }}
          >
            Save settings
          </button>
        </footer>
      </div>
    </Dialog>
  );
}
