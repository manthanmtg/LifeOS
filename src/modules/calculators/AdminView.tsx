"use client";

import { useId, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Search, X } from "lucide-react";
import { useModuleSettings } from "@/hooks/useModuleSettings";
import { AdminModuleSkeleton } from "@/components/ui/Skeletons";
import Dialog from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import {
  buildDefaultCalculatorsSettings,
  CALCULATOR_CATEGORIES,
  CALCULATOR_DEFINITIONS,
} from "./catalog";
import { visibleCalculatorIds } from "./catalog-visibility";
import { categoryIcons } from "./icons";
import type { CalculatorsModuleSettings } from "./types";
import CalculatorsPublicView, { matchesTool } from "./PublicView";

const defaults = buildDefaultCalculatorsSettings();
type Scope = "enabledCategories" | "enabledCalculators";

function hasVisibilityChanges(
  initial: CalculatorsModuleSettings,
  draft: CalculatorsModuleSettings,
) {
  return (["enabledCategories", "enabledCalculators"] as const).some((scope) =>
    Object.keys(defaults[scope]).some(
      (id) =>
        (initial[scope]?.[id] !== false) !== (draft[scope]?.[id] !== false),
    ),
  );
}

export default function CalculatorsAdminView() {
  const { settings, loaded, error, updateResult, updateSettings } =
    useModuleSettings<CalculatorsModuleSettings>(
      "calculatorsSettings",
      defaults,
    );
  const [editing, setEditing] = useState(false);
  // The settings hook updates optimistically. Keep the last confirmed catalog on failed saves.
  const [confirmed, setConfirmed] = useState<CalculatorsModuleSettings | null>(
    null,
  );
  const saved = confirmed ?? settings;

  if (!loaded)
    return (
      <div
        role="status"
        aria-label="Loading calculator settings"
        aria-busy="true"
      >
        <AdminModuleSkeleton />
      </div>
    );
  if (error && updateResult.status === "idle")
    return (
      <div role="alert" className="surface space-y-4 p-6">
        <h1 className="text-2xl font-bold">Calculators</h1>
        <p>Couldn’t load calculator visibility settings.</p>
        <Button onClick={() => window.location.reload()}>Try again</Button>
      </div>
    );

  return (
    <>
      <CalculatorsPublicView
        calculatorIds={visibleCalculatorIds(saved)}
        onManage={() => setEditing(true)}
      />
      {editing &&
        createPortal(
          <VisibilityDialog
            initial={saved}
            onClose={() => setEditing(false)}
            onSave={async (next) => {
              setConfirmed(saved);
              const ok = await updateSettings(next);
              if (ok) {
                setConfirmed(next);
                setEditing(false);
              }
              return ok;
            }}
          />,
          document.body,
        )}
    </>
  );
}

function Toggle({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      onClick={onChange}
      className="grid size-11 shrink-0 place-items-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
    >
      <span
        className={cn(
          "flex h-[22px] w-[38px] rounded-full p-[3px] transition-colors",
          checked ? "bg-[var(--series-secondary)]" : "bg-zinc-600/60",
        )}
      >
        <span
          className={cn(
            "size-4 rounded-full bg-[var(--ink-text)] shadow-sm motion-safe:transition-transform",
            checked && "translate-x-4",
          )}
        />
      </span>
    </button>
  );
}

function VisibilityDialog({
  initial,
  onSave,
  onClose,
}: {
  initial: CalculatorsModuleSettings;
  onSave: (next: CalculatorsModuleSettings) => Promise<boolean>;
  onClose: () => void;
}) {
  const titleId = useId();
  const [draft, setDraft] = useState(initial);
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const filtered = !!query.trim() || category !== "all";
  const dirty = hasVisibilityChanges(initial, draft);
  const visible = visibleCalculatorIds(draft);
  const groups = CALCULATOR_CATEGORIES.filter(
    (c) => category === "all" || c.id === category,
  )
    .map((c) => ({
      ...c,
      tools: CALCULATOR_DEFINITIONS.filter(
        (tool) => tool.categoryId === c.id && matchesTool(tool, query),
      ),
    }))
    .filter((group) => group.tools.length);
  function change(scope: Scope, values: Record<string, boolean>) {
    setDraft((current) => ({
      ...current,
      [scope]: { ...current[scope], ...values },
    }));
  }
  function setAll(scope: Scope, enabled: boolean) {
    change(
      scope,
      Object.fromEntries(
        Object.keys(defaults[scope]).map((id) => [id, enabled]),
      ),
    );
  }
  async function save() {
    setSaving(true);
    setFailed(false);
    if (!(await onSave(draft))) {
      setFailed(true);
      setSaving(false);
    }
  }
  return (
    <Dialog
      isOpen
      onClose={() => {
        if (!saving) onClose();
      }}
      aria-labelledby={titleId}
      className="flex max-h-[calc(100dvh-2rem)] max-w-2xl flex-col rounded-2xl bg-[var(--surface)]"
    >
      <header className="flex items-center justify-between gap-3 border-b border-[var(--hairline)] px-4 py-3 sm:px-6 sm:py-4">
        <div>
          <h2
            id={titleId}
            className="text-xl font-bold tracking-tight text-zinc-50"
          >
            Catalog visibility
          </h2>
          <p aria-live="polite" className="mt-1 text-sm text-zinc-400">
            {visible.length} of {CALCULATOR_DEFINITIONS.length} calculators
            visible
          </p>
        </div>
        <button
          type="button"
          aria-label="Close visibility settings"
          disabled={saving}
          onClick={onClose}
          className="grid size-11 place-items-center rounded-xl text-zinc-300 hover:bg-zinc-800/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
      </header>
      <div className="min-h-0 overflow-y-auto overscroll-contain">
        <fieldset
          disabled={saving}
          className="min-w-0 space-y-4 px-4 pb-4 sm:px-6"
        >
          <div className="sticky top-0 z-10 grid gap-2 bg-[var(--surface)] py-3 sm:grid-cols-[1fr_13rem]">
            <label className="relative min-w-0">
              <Search
                className="absolute left-3 top-3.5 size-4 text-zinc-400"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search calculator settings"
                placeholder="Search calculators"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-zinc-800 bg-zinc-950 pl-9 pr-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:text-sm"
              />
            </label>
            <select
              aria-label="Filter settings by category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="min-h-11 min-w-0 rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:text-sm"
            >
              <option value="all">All categories</option>
              {CALCULATOR_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          {!filtered && (
            <details className="group rounded-xl bg-zinc-800/30 px-3 text-sm">
              <summary className="flex min-h-11 list-none items-center justify-between rounded-xl font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent">
                Bulk actions
                <ChevronDown
                  aria-hidden="true"
                  className="size-4 group-open:rotate-180"
                />
              </summary>
              {(["enabledCategories", "enabledCalculators"] as const).map(
                (scope) => {
                  const label =
                    scope === "enabledCategories"
                      ? "Categories"
                      : "Calculators";
                  return (
                    <div
                      key={scope}
                      role="group"
                      aria-label={label}
                      className="grid grid-cols-2 items-center gap-x-2 border-t border-zinc-800 sm:flex"
                    >
                      <span className="col-span-2 mr-auto pt-2 font-medium text-zinc-400 sm:pt-0">
                        {label}
                      </span>
                      {[true, false].map((enabled) => (
                        <button
                          type="button"
                          key={String(enabled)}
                          onClick={() => setAll(scope, enabled)}
                          className="min-h-11 rounded-lg px-2 text-[13px] font-semibold hover:bg-zinc-800/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
                        >
                          {enabled ? "Enable all" : "Disable all"}
                        </button>
                      ))}
                    </div>
                  );
                },
              )}
            </details>
          )}
          {groups.map((group) => {
            const Icon = categoryIcons[group.id];
            const enabled = draft.enabledCategories?.[group.id] !== false;
            const headingId = `${titleId}-category-${group.id}`;
            return (
              <section
                key={group.id}
                aria-labelledby={headingId}
                className="overflow-hidden rounded-xl border border-[var(--hairline)]"
              >
                <div className="flex items-center gap-3 bg-zinc-800/30 py-1 pl-3 pr-2">
                  <Icon
                    aria-hidden="true"
                    className="size-5 shrink-0 text-zinc-300"
                  />
                  <h3 id={headingId} className="mr-auto text-sm font-semibold">
                    {group.name}
                  </h3>
                  <Toggle
                    label={group.name + " category"}
                    checked={enabled}
                    onChange={() =>
                      change("enabledCategories", { [group.id]: !enabled })
                    }
                  />
                </div>
                {!enabled && (
                  <p className="px-4 py-2 text-[13px] text-zinc-400">
                    Category hidden. Your individual choices are preserved.
                  </p>
                )}
                <ul className="divide-y divide-[var(--hairline)]">
                  {group.tools.map((tool) => {
                    const checked =
                      draft.enabledCalculators?.[tool.id] !== false;
                    return (
                      <li
                        key={tool.id}
                        className={cn(
                          "flex items-center justify-between gap-2 pl-4 pr-2 text-sm",
                          (!enabled || !checked) && "text-zinc-400",
                        )}
                      >
                        {tool.name}
                        <Toggle
                          label={tool.name}
                          checked={checked}
                          onChange={() =>
                            change("enabledCalculators", {
                              [tool.id]: !checked,
                            })
                          }
                        />
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
          {!groups.length && (
            <div className="space-y-2 pb-8 text-center">
              <p role="status" className="text-sm text-zinc-400">
                No matching calculators.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setCategory("all");
                }}
                className="min-h-11 rounded-xl px-3 text-sm font-semibold text-zinc-200 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                Clear filters
              </button>
            </div>
          )}
        </fieldset>
      </div>
      <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--hairline)] p-4 sm:px-6">
        {failed && (
          <p role="alert" className="mr-auto text-sm text-danger">
            Couldn’t save. Try again.
          </p>
        )}
        <Button
          variant="ghost"
          className="h-11 rounded-xl px-3 text-sm normal-case tracking-normal"
          onClick={onClose}
          disabled={saving}
        >
          Cancel
        </Button>
        <Button
          className="h-11 rounded-xl text-sm normal-case tracking-normal"
          onClick={save}
          disabled={saving || !dirty}
        >
          {saving ? "Saving…" : "Save changes"}
        </Button>
      </footer>
    </Dialog>
  );
}
