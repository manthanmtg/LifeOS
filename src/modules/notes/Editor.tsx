"use client";
import { useImperativeHandle, useState, type Ref } from "react";
import ShareNote from "./ShareNote";
import ReadNote from "./ReadNote";
import dynamic from "next/dynamic";
import {
  ArrowLeft,
  Share2,
  Check,
  Pencil,
  Pin,
  LayoutDashboard,
  History,
  Maximize2,
  Minimize2,
  Trash2,
  Paperclip,
  X,
  Link2,
  RotateCcw,
} from "lucide-react";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import Dialog from "@/components/ui/Dialog";
import { cn } from "@/lib/utils";
import { button, primary, request } from "./client";
import { noteKey, references, type NoteRecord, type Revision } from "./model";
import { useDraft } from "./useDraft";

const RichEditor = dynamic(() => import("./RichEditor"), {
  ssr: false,
  loading: () => (
    <div
      role="status"
      aria-label="Loading note editor"
      className="space-y-5 p-4"
    >
      <div className="flex gap-2" aria-hidden="true">
        <SkeletonBlock className="h-8 w-24" />
        <SkeletonBlock className="h-8 w-8" />
        <SkeletonBlock className="h-8 w-8" />
        <SkeletonBlock className="h-8 w-8" />
      </div>
      <div className="space-y-3" aria-hidden="true">
        <SkeletonBlock className="h-4 w-full" />
        <SkeletonBlock className="h-4 w-full" />
        <SkeletonBlock className="h-4 w-3/4" />
        <SkeletonBlock className="h-4 w-5/6" />
      </div>
    </div>
  ),
});
const iconButton =
  "inline-flex size-11 items-center justify-center rounded-lg md:size-9 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 aria-pressed:bg-accent/10 aria-pressed:text-accent";

export type EditorHandle = Pick<
  ReturnType<typeof useDraft>,
  "flush" | "reconcile"
>;

export default function Editor({
  ref,
  record,
  initiallyEditing,
  onShareChange,
  rows,
  save,
  select,
  back,
  focus,
  setFocus,
}: {
  ref: Ref<EditorHandle>;
  record: NoteRecord;
  initiallyEditing: boolean;
  onShareChange: (expiresAt?: string) => void;
  rows: NoteRecord[];
  save: (saved: NoteRecord) => void;
  select: (row: NoteRecord) => void;
  back: () => void;
  focus: boolean;
  setFocus: (focus: boolean) => void;
}) {
  const {
    draft,
    edit,
    status,
    error,
    flush,
    apply,
    reconcile,
    revision,
    refresh,
  } = useDraft(record, save);
  useImperativeHandle(ref, () => ({ flush, reconcile }), [flush, reconcile]);
  const [sharing, setSharing] = useState(false);
  const [editing, setEditing] = useState(initiallyEditing);
  const [markdown, setMarkdown] = useState(false);
  const [history, setHistory] = useState<Revision[] | null>();
  const [historyError, setHistoryError] = useState("");
  const [busy, setBusy] = useState(false);
  const { trashed, files } = record.payload;
  const editable = editing && !trashed;
  const links = references(draft.body);

  function resolveLink(name: string) {
    return rows.find(
      (r) => !r.payload.trashed && noteKey(r.payload.name) === noteKey(name),
    );
  }

  async function action(body: unknown) {
    setBusy(true);
    try {
      if ((await apply(body)) && trashed) setEditing(false);
    } finally {
      setBusy(false);
    }
  }

  async function showHistory() {
    if (!(await flush())) return;
    setHistory(null);
    setHistoryError("");
    try {
      setHistory(await request<Revision[]>("/api/notes?id=" + record.id));
    } catch {
      setHistoryError("Could not load history.");
    }
  }

  return (
    <section
      aria-label="Note editor"
      className={cn(
        "min-w-0 flex-1 rounded-2xl bg-zinc-950 md:rounded-l-none",
        focus &&
          "fixed inset-0 z-[80] overflow-auto rounded-none [padding-top:env(safe-area-inset-top)] [padding-bottom:env(safe-area-inset-bottom)]",
      )}
    >
      <div className={cn("mx-auto", focus && "max-w-4xl py-6")}>
        <div
          className={cn(
            "sticky z-10 flex flex-wrap items-center justify-between gap-1 rounded-t-2xl bg-zinc-950 px-2 py-2 sm:px-4",
            focus
              ? "top-0"
              : "top-[calc(3rem+env(safe-area-inset-top))] lg:top-0",
          )}
        >
          <button
            className={cn(iconButton, "md:hidden")}
            aria-label="Back to notes"
            onClick={back}
          >
            <ArrowLeft size={18} />
          </button>
          <span
            className={cn(
              "px-1 text-xs text-zinc-400",
              !editable && !trashed && "max-[359px]:sr-only",
            )}
            role="status"
          >
            {trashed
              ? "In trash"
              : busy
                ? "Working…"
                : editable
                  ? status
                  : "Read only"}
          </span>
          {trashed ? (
            <div className="flex items-center">
              {focus && (
                <button
                  className={iconButton}
                  aria-label="Exit focus mode"
                  onClick={() => setFocus(false)}
                >
                  <Minimize2 size={16} />
                </button>
              )}
              <button
                className={button}
                disabled={busy}
                onClick={() => action({ action: "restore" })}
              >
                <RotateCcw size={16} />
                Restore
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center">
              {!editable && (
                <button
                  className={cn(
                    iconButton,
                    record.sharedUntil && "text-accent bg-accent/10",
                  )}
                  aria-label="Share note"
                  title="Share note"
                  onClick={() => setSharing(true)}
                >
                  <Share2 size={17} />
                </button>
              )}
              <button
                className={iconButton}
                aria-label="Version history"
                title="Version history"
                onClick={showHistory}
              >
                <History size={16} />
              </button>
              <button
                className={iconButton}
                aria-label={focus ? "Exit focus mode" : "Focus mode"}
                title={focus ? "Exit focus mode" : "Focus mode"}
                onClick={() => setFocus(!focus)}
              >
                {focus ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
              </button>
              <button
                className={cn(
                  iconButton,
                  "text-accent",
                  editable && "bg-accent/10",
                )}
                aria-label={editable ? "Done editing" : "Edit note"}
                title={editable ? "Done editing" : "Edit note"}
                disabled={busy}
                onClick={async () => {
                  if (!editable || (await flush())) setEditing(!editable);
                }}
              >
                {editable ? <Check size={18} /> : <Pencil size={18} />}
              </button>
            </div>
          )}
        </div>
        {record.sharedUntil && !trashed && (
          <p className="mx-5 rounded-lg bg-accent/10 px-3 py-2 text-xs text-accent sm:mx-8">
            Shared until {new Date(record.sharedUntil).toLocaleString()}. Edits
            are visible to link holders.
          </p>
        )}
        {error && (
          <div
            role="alert"
            className="mx-4 rounded-lg bg-danger-muted p-3 text-sm text-danger"
          >
            {error}{" "}
            {status === "Unsaved" && (
              <button className="underline" onClick={flush}>
                Retry save
              </button>
            )}
          </div>
        )}
        {!editable ? (
          <>
            <div className="space-y-2 px-5 py-4 sm:px-8">
              <h2 className="text-2xl font-semibold tracking-tight [overflow-wrap:anywhere] sm:text-3xl">
                {draft.name}
              </h2>
              {draft.tags && (
                <p className="text-sm text-accent [overflow-wrap:anywhere]">
                  {draft.tags}
                </p>
              )}
            </div>
            <ReadNote
              body={draft.body}
              resolveLink={resolveLink}
              select={select}
            />
          </>
        ) : (
          <>
            <div className="space-y-3 px-5 py-4 sm:px-8">
              <input
                aria-label="Note name"
                className="w-full bg-transparent text-2xl font-semibold tracking-tight outline-none sm:text-3xl"
                maxLength={120}
                value={draft.name}
                placeholder="Note name"
                onChange={(e) => edit({ name: e.target.value })}
              />
              <div className="flex flex-wrap items-center gap-3">
                <input
                  aria-label="Tags"
                  className="min-w-32 w-full md:flex-1 bg-transparent text-base md:text-sm text-accent outline-none placeholder:text-zinc-500"
                  value={draft.tags}
                  placeholder="Add tags, separated by commas"
                  onChange={(e) => edit({ tags: e.target.value })}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-1">
                <div className="flex rounded-lg bg-zinc-900 p-1 text-xs">
                  {["Rich text", "Markdown"].map((mode) => (
                    <button
                      key={mode}
                      aria-pressed={markdown === (mode === "Markdown")}
                      className="rounded-md px-2 py-1.5 text-zinc-400 aria-pressed:bg-zinc-800 aria-pressed:text-zinc-100"
                      onClick={() => setMarkdown(mode === "Markdown")}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
                <div className="flex">
                  <button
                    className={iconButton}
                    aria-pressed={draft.pinned}
                    aria-label="Pin note"
                    title="Pin note"
                    onClick={() => edit({ pinned: !draft.pinned })}
                  >
                    <Pin size={16} />
                  </button>
                  <button
                    className={iconButton}
                    aria-pressed={draft.dashboard}
                    aria-label="Show on dashboard"
                    title="Show on dashboard"
                    onClick={() => edit({ dashboard: !draft.dashboard })}
                  >
                    <LayoutDashboard size={16} />
                  </button>
                </div>
              </div>
            </div>
            {markdown ? (
              <textarea
                aria-label="Markdown source"
                value={draft.body}
                onChange={(e) => edit({ body: e.target.value })}
                placeholder="Write Markdown here…"
                className="min-h-[42vh] w-full border-y border-zinc-800 bg-transparent px-5 py-4 font-mono text-base md:text-sm leading-7 outline-none sm:px-8"
              />
            ) : (
              <RichEditor
                key={revision}
                body={draft.body}
                openLink={(name) => {
                  const target = resolveLink(name);
                  if (target) select(target);
                }}
                edit={(body) => edit({ body })}
              />
            )}
          </>
        )}
        {(editable || links.length > 0 || files.length > 0) && (
          <div className="space-y-3 border-t border-zinc-800 px-5 py-4 text-sm sm:px-8">
            {(editable || links.length > 0) && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                <Link2 size={16} />
                {editable && !links.length && "Link a note with [[note name]]"}
                {links.map((name) => {
                  const target = resolveLink(name);
                  return (
                    <button
                      key={name}
                      className="max-w-full truncate rounded-md bg-accent/10 px-2 py-1 text-accent disabled:text-zinc-400"
                      disabled={!target}
                      onClick={() => target && select(target)}
                    >
                      {name}
                      {!target && " · missing"}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              {editable && (
                <label
                  className={cn(
                    button,
                    "relative cursor-pointer border border-zinc-800 focus-within:ring-1 focus-within:ring-accent",
                  )}
                >
                  <Paperclip size={15} />
                  Attach file
                  <input
                    className="sr-only"
                    type="file"
                    disabled={busy}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const data = new FormData();
                      data.set("file", file);
                      e.target.value = "";
                      void action(data);
                    }}
                  />
                </label>
              )}
              {files.map((file) => (
                <div
                  key={file.id}
                  className="flex max-w-full items-center gap-1 rounded-lg bg-zinc-900 px-2 py-1"
                >
                  <a
                    className="truncate text-accent"
                    download
                    href={"/api/notes?id=" + record.id + "&file=" + file.id}
                  >
                    {file.name}
                  </a>
                  {editable && (
                    <button
                      className="p-1 hover:text-danger"
                      aria-label={"Remove " + file.name}
                      disabled={busy}
                      onClick={() => {
                        if (
                          window.confirm("Remove this attachment permanently?")
                        )
                          void action({ action: "remove", file: file.id });
                      }}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              ))}
              {!files.length && editable && (
                <span className="text-xs text-zinc-500">8 MiB per note</span>
              )}
              {editable && (
                <button
                  className={cn(iconButton, "ml-auto hover:text-danger")}
                  aria-label="Move to trash"
                  title="Move to trash"
                  disabled={busy}
                  onClick={() => {
                    if (
                      window.confirm(
                        record.sharedUntil
                          ? "Move this note to Trash? Its shared link will be revoked even if you undo."
                          : "Move this note to Trash?",
                      )
                    )
                      void action({ action: "trash" });
                  }}
                >
                  <Trash2 size={16} />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
      {sharing && !trashed && (
        <ShareNote
          record={record}
          changed={onShareChange}
          close={() => setSharing(false)}
        />
      )}
      <Dialog
        isOpen={history !== undefined}
        onClose={() => setHistory(undefined)}
        aria-label="Version history"
        className="max-h-[80dvh] overflow-auto p-5"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-semibold">Version history</h2>
          <button
            aria-label="Close history"
            onClick={() => setHistory(undefined)}
          >
            <X size={18} />
          </button>
        </div>
        {historyError ? (
          <p role="alert">{historyError}</p>
        ) : history === null ? (
          <SkeletonBlock className="h-32" />
        ) : !history?.length ? (
          <p>No previous versions yet.</p>
        ) : (
          history.map((item, index) => (
            <details
              className="border-t border-zinc-800 py-3 text-sm"
              key={index}
            >
              <summary className="cursor-pointer break-words">
                {new Date(item.date).toLocaleString()} · {item.name}
              </summary>
              <p className="mt-3 text-accent">{item.tags.join(", ")}</p>
              <pre className="my-3 max-h-60 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-zinc-900 p-3">
                {item.body}
              </pre>
              {editable && (
                <button
                  className={primary}
                  onClick={() => {
                    edit({
                      name: item.name,
                      body: item.body,
                      tags: item.tags.join(", "),
                    });
                    refresh();
                    setHistory(undefined);
                    void flush();
                  }}
                >
                  Restore version
                </button>
              )}
            </details>
          ))
        )}
      </Dialog>
    </section>
  );
}
