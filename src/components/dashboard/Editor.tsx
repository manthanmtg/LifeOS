"use client";
import { useState } from "react";
import {
  ArrowUp,
  ArrowDown,
  GripVertical,
  Pin,
  Plus,
  X,
  Check,
  RotateCcw,
} from "lucide-react";
import { Switch } from "@/components/ui/Switch";
import { cn } from "@/lib/utils";
import type { DashboardSettings, View } from "@/lib/dashboard/settings";
import { defaults, ordered, panels, label, view, size, spans } from "./views";

export const control =
  "inline-flex items-center justify-center min-h-10 gap-2 rounded-xl border border-zinc-800 bg-[var(--surface)] px-3 text-sm font-medium text-zinc-200 hover:border-accent/60 disabled:opacity-40";
const icon =
  "inline-grid place-items-center size-11 sm:size-10 hover:bg-zinc-800 rounded-lg disabled:opacity-30";
export type Visibility = Record<string, boolean>;

export function Editor({
  initial,
  visibility,
  modules,
  start,
  cancel,
  save,
}: {
  initial: DashboardSettings;
  visibility: Visibility;
  modules: string[];
  start: number;
  cancel: () => void;
  save: (
    settings: DashboardSettings,
    flags: Visibility,
    index: number,
  ) => Promise<void>;
}) {
  const [draft, set] = useState(initial),
    [flags, update] = useState(visibility),
    [index, select] = useState(start);
  const [mobile, setMobile] = useState(false),
    [saving, busy] = useState(false),
    [error, fail] = useState("");
  const active = draft.views[index];
  const items = ordered(active, mobile);
  function edit(patch: Partial<View>) {
    set({
      ...draft,
      views: draft.views.map((v, i) => (i === index ? { ...v, ...patch } : v)),
    });
  }
  function move(key: string, to: number) {
    if (!items.includes(key)) return;
    const next = items.filter((k) => k !== key);
    next.splice(to, 0, key);
    edit(mobile ? { mobile: next } : { items: next });
  }
  async function submit() {
    const names = draft.views.map((v) => v.name.trim().toLowerCase());
    if (names.includes("") || new Set(names).size !== names.length) {
      fail("Give every view a different, non-empty name.");
      return;
    }
    busy(true);
    fail("");
    try {
      await save(draft, flags, index);
    } catch {
      fail("Layout could not be saved. Your edits are still here.");
      busy(false);
    }
  }
  return (
    <section className="space-y-5">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h2 className="text-xl font-semibold">Layout Configuration</h2>
        <div className="flex gap-2">
          <button className={control} disabled={saving} onClick={cancel}>
            Cancel
          </button>
          <button
            className={cn(control, "bg-zinc-50 text-zinc-950")}
            disabled={saving}
            onClick={submit}
          >
            <Check size={16} />
            {saving ? "Saving…" : "Save layout"}
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      <fieldset disabled={saving} className="space-y-5 min-w-0">
        <div className="flex flex-wrap gap-3">
          <label className="text-sm">
            Greeting name{" "}
            <input
              className={cn(control, "max-w-full")}
              value={draft.name}
              placeholder="Optional"
              maxLength={40}
              onChange={(e) => set({ ...draft, name: e.target.value })}
            />
          </label>
          <button
            className={control}
            onClick={() => {
              set(defaults(modules));
              select(0);
              update({});
              fail("");
            }}
          >
            <RotateCcw size={15} />
            Reset dashboard
          </button>
        </div>
        <div className="flex gap-2 flex-wrap">
          {draft.views.map((v, i) => (
            <button
              key={i}
              className={cn(control, index === i && "border-accent")}
              aria-pressed={index === i}
              onClick={() => select(i)}
            >
              {v.name || "Untitled"}
            </button>
          ))}
          <button
            disabled={draft.views.length >= 12}
            className={control}
            onClick={() => {
              set({ ...draft, views: [...draft.views, view("New view", [])] });
              select(draft.views.length);
            }}
          >
            <Plus size={16} />
            New view
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            aria-label="View name"
            className={control}
            value={active.name}
            maxLength={32}
            onChange={(e) => edit({ name: e.target.value })}
          />
          <button
            className={control}
            disabled={index === 0}
            onClick={() => {
              set({
                ...draft,
                views: [active, ...draft.views.filter((v) => v !== active)],
              });
              select(0);
            }}
          >
            Make default
          </button>
          <button
            className={control}
            disabled={draft.views.length === 1}
            onClick={() => {
              set({ ...draft, views: draft.views.filter((v) => v !== active) });
              select(0);
            }}
          >
            Remove view
          </button>
          <select
            className={control}
            aria-label="Layout order"
            value={mobile ? "mobile" : "desktop"}
            onChange={(e) => setMobile(e.target.value === "mobile")}
          >
            <option value="desktop">Desktop order</option>
            <option value="mobile">Phone order</option>
          </select>
        </div>
        <p className="text-sm text-zinc-400">
          Drag or use the arrows to reorder. Pin moves a panel to the top.
          Section titles start a new row.
        </p>
        <div className="space-y-2">
          {items.map((k, i) => (
            <div
              key={k}
              draggable
              onDragStart={(e) => e.dataTransfer.setData("text/plain", k)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                move(e.dataTransfer.getData("text/plain"), i);
              }}
              className="surface flex flex-wrap gap-1 items-center p-2 text-sm"
            >
              <GripVertical className="text-zinc-500 cursor-grab" size={17} />
              <span className="flex-1 min-w-32 font-medium">
                {label(k)}
                {flags[k] === false ? " · hidden" : ""}
              </span>
              <input
                className={cn(control, "w-40")}
                placeholder="Section title"
                aria-label={"Heading for " + label(k)}
                maxLength={50}
                value={active.headings[k] || ""}
                onChange={(e) =>
                  edit({
                    headings: { ...active.headings, [k]: e.target.value },
                  })
                }
              />
              <select
                className={control}
                aria-label={"Size of " + label(k)}
                value={size(active, k)}
                onChange={(e) =>
                  edit({
                    sizes: {
                      ...active.sizes,
                      [k]: e.target.value as keyof typeof spans,
                    },
                  })
                }
              >
                {Object.keys(spans).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <div className="flex">
                {[Pin, ArrowUp, ArrowDown, X].map((Icon, n) => (
                  <button
                    key={n}
                    className={icon}
                    disabled={
                      (n <= 1 && i === 0) || (n === 2 && i === items.length - 1)
                    }
                    aria-label={
                      ["Pin ", "Move up ", "Move down ", "Remove "][n] +
                      label(k)
                    }
                    onClick={() =>
                      n === 3
                        ? edit({
                            items: active.items.filter((x) => x !== k),
                            mobile: active.mobile.filter((x) => x !== k),
                          })
                        : move(k, [0, i - 1, i + 1][n])
                    }
                  >
                    <Icon size={16} />
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <h3 className="font-semibold">Add to this view</h3>
        <div className="flex gap-2 flex-wrap">
          {[...Object.keys(panels), ...modules]
            .filter((k) => !items.includes(k))
            .map((k) => (
              <button
                key={k}
                className={control}
                onClick={() => {
                  edit({ items: [...active.items, k] });
                  if (flags[k] === false) update({ ...flags, [k]: true });
                }}
              >
                <Plus size={14} />
                {label(k)}
              </button>
            ))}
        </div>
        <h3 className="font-semibold">Module visibility across views</h3>
        <div
          role="list"
          aria-label="Dashboard widgets"
          className="grid gap-x-6 md:grid-cols-2 lg:grid-cols-3"
        >
          {modules.map((k) => (
            <div
              role="listitem"
              key={k}
              className="flex items-center justify-between text-sm border-b border-zinc-800"
            >
              <span>{label(k)}</span>
              <Switch
                aria-label={"Show " + label(k) + " widget"}
                checked={flags[k] !== false}
                onCheckedChange={(on) => update({ ...flags, [k]: on })}
              />
            </div>
          ))}
        </div>
      </fieldset>
    </section>
  );
}
