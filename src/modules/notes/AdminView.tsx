"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  NotebookPen,
  RefreshCw,
  Pin,
  Plus,
  Search,
  Trash2,
  LayoutDashboard,
  Files,
  Paperclip,
} from "lucide-react";
import { cn } from "@/lib/utils";
import Toast from "@/components/ui/Toast";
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
  const [deleted, setDeleted] = useState<NoteRecord | null>(null);
  const dismissUndo = useCallback(() => setDeleted(null), []);
  const [undoError, setUndoError] = useState("");
  const [selected, setSelected] = useState("");
  const [newNoteId, setNewNoteId] = useState("");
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

  const container = useRef<HTMLDivElement>(null);
  const read = useRef<AbortController | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async (manual = false) => {
    if (read.current) return;
    const controller = new AbortController();
    read.current = controller;
    if (manual) setRefreshing(true);
    try {
      const data = await request<NoteRecord[]>(
        "/api/content?module_type=note",
        {
          signal: controller.signal,
          cache: "no-store",
        },
      );
      if (controller.signal.aborted) return;
      const next = handle.current?.reconcile(data) ?? data;
      setRows((previous) =>
        previous.length === next.length &&
        previous.every(
          (row, i) =>
            row.id === next[i].id &&
            row.version === next[i].version &&
            row.sharedUntil === next[i].sharedUntil,
        )
          ? previous
          : next,
      );
      setError("");
    } catch {
      if (!controller.signal.aborted)
        setError("Could not refresh notes. Try again.");
    } finally {
      if (read.current === controller) {
        read.current = null;
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    const poll = () => {
      if (!document.hidden) void refresh();
    };
    void refresh();
    const interval = window.setInterval(poll, 5000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", poll);
      read.current?.abort();
      read.current = null;
    };
  }, [refresh]);

  const save = useCallback((saved: NoteRecord) => {
    // A read started before this write may still contain the older version.
    read.current?.abort();
    if (saved.payload.trashed) {
      setDeleted(saved);
      setSelected("");
      setFocus(false);
    } else {
      setDeleted((previous) => (previous?.id === saved.id ? null : previous));
    }
    setRows((previous) => [
      saved.payload.trashed
        ? saved
        : {
            ...saved,
            sharedUntil: previous.find((row) => row.id === saved.id)
              ?.sharedUntil,
          },
      ...previous.filter((row) => row.id !== saved.id),
    ]);
  }, []);
  async function undo(note: NoteRecord) {
    setUndoError("");
    try {
      const restored = await sendNote({ action: "restore" }, note);
      handle.current?.reconcile([restored]);
      save(restored);
    } catch {
      setUndoError("Could not undo. Open Trash to check the note.");
    }
  }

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

  const group = useMemo(
    () =>
      rows.filter(({ payload: p }) =>
        view === "Trash"
          ? p.trashed
          : !p.trashed && (view === "All" || p.dashboard),
      ),
    [rows, view],
  );
  const tags = useMemo(
    () => [...new Set(group.flatMap((r) => r.payload.tags))].sort(),
    [group],
  );
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return group
      .filter(
        ({ payload: p }) =>
          (!tag || p.tags.includes(tag)) &&
          (!needle ||
            [p.name, p.body, ...p.tags].some((text) =>
              text.toLowerCase().includes(needle),
            )),
      )
      .sort((a, b) => Number(b.payload.pinned) - Number(a.payload.pinned));
  }, [group, tag, query]);
  const current = useMemo(
    () => rows.find((row) => row.id === selected),
    [rows, selected],
  );
  async function open(row?: NoteRecord, nextView: View = view) {
    if (handle.current && !(await handle.current.flush())) return;
    if (nextView !== view) {
      setView(nextView);
      setQuery("");
      setTag("");
    }
    if (
      row &&
      row.id !== selected &&
      window.matchMedia("(max-width: 767px)").matches
    )
      container.current?.scrollIntoView?.({ block: "start" });
    setNewNoteId("");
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
  return (
    <div
      ref={container}
      className="scroll-mt-[calc(3.5rem+env(safe-area-inset-top))] space-y-5 lg:scroll-mt-4"
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Notes</h1>
          <p className="mt-1 hidden text-sm text-zinc-400 sm:block">
            Press ⌘ / Ctrl + K and choose Quick capture to append from anywhere.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            aria-label="Refresh notes"
            title="Refresh notes"
            className={cn(button, "size-11 p-0")}
            onClick={() => refresh(true)}
            disabled={refreshing}
          >
            <RefreshCw
              size={18}
              className={cn(refreshing && "motion-safe:animate-spin")}
            />
          </button>
          <button className={cn(primary, "min-h-11")} onClick={start}>
            <Plus size={16} />
            New note
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div
        className={cn(
          "flex md:min-h-[65dvh] rounded-2xl border border-zinc-800 bg-zinc-950",
          current && "min-h-[65dvh]",
        )}
      >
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
                  className="flex items-center min-h-11 gap-1 rounded-lg px-2 py-2 text-xs text-zinc-400 hover:bg-zinc-800 aria-pressed:bg-zinc-800 aria-pressed:text-zinc-100"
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
              className={cn(field, "pl-9 text-base md:text-sm")}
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
          <div className="mt-3 space-y-1 md:max-h-[62dvh] md:overflow-y-auto">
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
                  <span className="mt-1 line-clamp-3 break-words text-sm text-zinc-400 md:line-clamp-1 md:text-xs">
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
            initiallyEditing={newNoteId === current.id}
            rows={rows}
            save={save}
            onShareChange={(sharedUntil) => {
              read.current?.abort();
              setRows((previous) =>
                previous.map((row) =>
                  row.id === current.id ? { ...row, sharedUntil } : row,
                ),
              );
            }}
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
                  ? "Edit a note and tap the dashboard icon to show it here."
                  : "Choose the pencil to edit. Changes save as you type."}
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
      {deleted && (
        <Toast
          key={deleted.id + deleted.version}
          type="info"
          message="Note moved to Trash"
          isVisible
          duration={8000}
          onClose={dismissUndo}
          action={{ label: "Undo", onClick: () => void undo(deleted) }}
        />
      )}
      {undoError && (
        <Toast
          type="error"
          message={undoError}
          isVisible
          onClose={() => setUndoError("")}
        />
      )}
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
              setNewNoteId(row.id);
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
