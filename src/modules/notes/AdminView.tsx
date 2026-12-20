"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  NotebookPen,
  Pin,
  Plus,
  Search,
  Trash2,
  LayoutDashboard,
  Files,
  Paperclip,
} from "lucide-react";
import { cn } from "@/lib/utils";
import Dialog from "@/components/ui/Dialog";
import { AdminModuleSkeleton } from "@/components/ui/Skeletons";
import { button, field, primary, request, sendNote } from "./client";
import type { NoteRecord } from "./model";
import Editor, { type EditorHandle } from "./Editor";

type View = "All" | "Dashboard" | "Trash";

export default function NotesAdmin() {
  const [rows, setRows] = useState<NoteRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState("");
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState("");
  const params = useSearchParams();
  const [view, setView] = useState<View>(
    params.has("dashboard") ? "Dashboard" : "All",
  );
  const [focus, setFocus] = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [createError, setCreateError] = useState("");
  const [busy, setBusy] = useState(false);
  const handle = useRef<EditorHandle>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    request<NoteRecord[]>("/api/content?module_type=note", {
      signal: controller.signal,
    })
      .then((data) => setRows(data))
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Could not load notes. Refresh to try again.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const save = useCallback((saved: NoteRecord) => {
    setRows((previous) => [
      saved,
      ...previous.filter((row) => row.id !== saved.id),
    ]);
  }, []);
  useEffect(() => {
    const capture = (event: Event) =>
      save((event as CustomEvent<NoteRecord>).detail);
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.defaultPrevented) setFocus(false);
    }
    window.addEventListener("note-appended", capture);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("note-appended", capture);
      window.removeEventListener("keydown", escape);
    };
  }, [save]);

  const group = rows.filter(({ payload: p }) =>
    view === "Trash"
      ? p.trashed
      : !p.trashed && (view === "All" || p.dashboard),
  );
  const tags = [...new Set(group.flatMap((r) => r.payload.tags))].sort();
  const visible = group
    .filter(
      ({ payload: p }) =>
        (!tag || p.tags.includes(tag)) &&
        [p.name, p.body, ...p.tags].some((text) =>
          text.toLowerCase().includes(query.trim().toLowerCase()),
        ),
    )
    .sort((a, b) => Number(b.payload.pinned) - Number(a.payload.pinned));
  const current = rows.find((row) => row.id === selected);
  async function open(row?: NoteRecord, nextView: View = view) {
    if (handle.current && !(await handle.current.flush())) return;
    if (nextView !== view) {
      setView(nextView);
      setQuery("");
      setTag("");
    }
    setSelected(row?.id ?? "");
    if (!row) setFocus(false);
  }
  async function start() {
    if (handle.current && !(await handle.current.flush())) return;
    setCreating(true);
    setCreateError("");
    setName("");
  }
  if (loading) return <AdminModuleSkeleton />;
  if (error)
    return (
      <p role="alert" className="text-danger">
        {error}
      </p>
    );
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Notes</h1>
          <p className="mt-1 hidden text-sm text-zinc-400 sm:block">
            Press ⌘ / Ctrl + K and choose Quick capture to append from anywhere.
          </p>
        </div>
        <button className={primary} onClick={start}>
          <Plus size={16} />
          New note
        </button>
      </div>
      <div className="flex min-h-[65dvh] rounded-2xl border border-zinc-800 bg-zinc-950">
        <aside
          className={cn(
            "min-w-0 w-full rounded-l-2xl bg-zinc-900/40 p-3 md:block md:w-64 md:shrink-0 md:border-r md:border-zinc-800 lg:w-72",
            current && "hidden",
            focus && "md:hidden",
          )}
        >
          <div className="mb-3 flex items-center justify-between gap-1">
            {(["All", "Dashboard", "Trash"] as const).map((value) => {
              const Icon =
                value === "Trash"
                  ? Trash2
                  : value === "Dashboard"
                    ? LayoutDashboard
                    : Files;
              return (
                <button
                  key={value}
                  aria-pressed={view === value}
                  onClick={() => open(undefined, value)}
                  className="flex items-center gap-1 rounded-lg px-2 py-2 text-xs text-zinc-400 hover:bg-zinc-800 aria-pressed:bg-zinc-800 aria-pressed:text-zinc-100"
                >
                  <Icon size={14} />
                  {value}
                </button>
              );
            })}
          </div>
          <label className="relative block">
            <Search className="absolute left-3 top-3 text-zinc-500" size={15} />
            <input
              className={cn(field, "pl-9")}
              type="search"
              aria-label="Search notes"
              placeholder="Search notes"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          {(!!tags.length || tag) && (
            <select
              aria-label="Filter by tag"
              className={cn(
                field,
                "mt-2 border-transparent bg-transparent text-zinc-400",
              )}
              value={tag}
              onChange={(e) => setTag(e.target.value)}
            >
              <option value="">All tags</option>
              {tags.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          )}
          <div className="mt-3 max-h-[62dvh] space-y-1 overflow-y-auto">
            {visible.map((row) => {
              const p = row.payload;
              return (
                <button
                  key={row.id}
                  aria-pressed={current?.id === row.id}
                  onClick={() => open(row)}
                  className="block w-full rounded-xl border border-transparent p-3 text-left hover:bg-zinc-900 aria-pressed:border-accent/25 aria-pressed:bg-accent/10"
                >
                  <span className="flex items-center gap-2 text-sm font-medium">
                    {p.pinned && (
                      <Pin size={13} className="shrink-0 text-accent" />
                    )}
                    <span className="truncate">{p.name}</span>
                    {!!p.files.length && (
                      <Paperclip size={13} className="shrink-0 text-zinc-400" />
                    )}
                  </span>
                  <span className="mt-1 block truncate text-xs text-zinc-400">
                    {p.body.trim() || "Empty note"}
                  </span>
                  <span className="mt-2 flex gap-2 text-xs text-zinc-500">
                    <time className="shrink-0">
                      {new Date(row.updated_at).toLocaleDateString()}
                    </time>
                    <span className="truncate text-accent">
                      {p.tags.map((t) => "#" + t).join(" ")}
                    </span>
                  </span>
                </button>
              );
            })}
            {!visible.length && (
              <p className="py-6 text-center text-sm text-zinc-400">
                {query || tag
                  ? "No matching notes"
                  : view === "Trash"
                    ? "Trash is empty"
                    : view === "Dashboard"
                      ? "No dashboard notes"
                      : "No notes yet"}
              </p>
            )}
          </div>
        </aside>
        {current ? (
          <Editor
            ref={handle}
            key={current.id}
            record={current}
            rows={rows}
            save={save}
            back={() => open()}
            select={(row) => open(row, "All")}
            focus={focus}
            setFocus={setFocus}
          />
        ) : (
          <div className="hidden flex-1 flex-col items-center justify-center gap-3 p-6 text-center md:flex">
            <NotebookPen size={32} className="mb-2 text-accent" />
            <h2 className="text-lg font-medium">
              {visible.length
                ? "Select a note"
                : view === "Trash"
                  ? "Trash is empty"
                  : view === "Dashboard"
                    ? "Choose dashboard notes"
                    : "Start a note"}
            </h2>
            <p className="max-w-xs text-sm leading-6 text-zinc-400">
              {view === "Trash"
                ? "Open a deleted note to restore it."
                : view === "Dashboard"
                  ? "Use the dashboard icon in a note to show it here."
                  : "Write in rich text or Markdown. Changes save as you type."}
            </p>
            {view === "All" && (
              <button className={button} onClick={start}>
                <Plus size={16} />
                New note
              </button>
            )}
          </div>
        )}
      </div>
      <Dialog
        isOpen={creating}
        onClose={() => {
          if (!busy) setCreating(false);
        }}
        initialFocusRef={input}
        aria-label="New note"
        className="p-6"
      >
        <form
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            setBusy(true);
            setCreateError("");
            try {
              const row = await sendNote({ name });
              save(row);
              setQuery("");
              setTag("");
              setView("All");
              setSelected(row.id);
              setCreating(false);
            } catch (err) {
              setCreateError((err as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <h2 className="text-lg font-semibold">New note</h2>
          <input
            aria-label="Note name"
            className={field}
            ref={input}
            value={name}
            maxLength={120}
            placeholder="Give your note a unique name"
            onChange={(e) => setName(e.target.value)}
          />
          {createError && (
            <p className="text-sm text-danger" role="alert">
              {createError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              className={button}
              type="button"
              disabled={busy}
              onClick={() => setCreating(false)}
            >
              Cancel
            </button>
            <button className={primary} disabled={!name.trim() || busy}>
              Create note
            </button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
