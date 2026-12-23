"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Camera, MapPin, PenLine, Star, Tag, Trash2, X } from "lucide-react";
import { ContentListSkeleton } from "@/components/ui/Skeletons";
import { cn } from "@/lib/utils";
import { displayDate, parseTags, request } from "./library";
import {
  JournalSchema,
  kinds,
  moods,
  type Entry,
  type JournalRecord,
} from "./model";

import { field, moodIcons, primary, tool } from "./presentation";

const secondary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium text-zinc-200 hover:bg-zinc-800";

async function resizePhoto(file: File) {
  if (file.size > 20000000 || !/^image\/(jpeg|png|webp)$/.test(file.type))
    throw new Error("Choose a JPEG, PNG or WebP photo under 20 MB.");
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1440 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Couldn’t process this image.");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL("image/jpeg", 0.82);
    return data.length <= 1500000 ? data : canvas.toDataURL("image/jpeg", 0.58);
  } finally {
    bitmap.close();
  }
}

export type OpenEntry = { id: string } | { initial: Entry };
type Props = {
  target: OpenEntry;
  close: () => void;
  changed: (message: string, entry?: Entry) => void;
};

export default function EntryDialog({ target, close, changed }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [record, setRecord] = useState<JournalRecord>();
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<Entry | null>(
    "initial" in target ? target.initial : null,
  );
  const [tags, setTags] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<"delete" | "discard" | null>(null);
  const initial = "initial" in target ? target.initial : record?.payload;
  const editing = !!draft;
  const dirty =
    !!draft && (draft !== initial || tags !== initial?.tags.join(", "));
  const text = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);
  useEffect(() => {
    if (!("id" in target)) return;
    const c = new AbortController();
    request<JournalRecord>("/" + target.id, { signal: c.signal })
      .then((data) => {
        if (!c.signal.aborted) setRecord(data);
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      });
    return () => c.abort();
  }, [target, attempt]);
  useEffect(() => {
    if (editing) text.current?.focus();
  }, [editing]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function dismiss() {
    if (busy) return;
    if (confirm) {
      setConfirm(null);
      return;
    }
    if (dirty) {
      setConfirm("discard");
      return;
    }
    close();
  }
  function patch(values: Partial<Entry>) {
    setDraft((old) => (old ? { ...old, ...values } : null));
  }
  async function attach(file: File) {
    setBusy(true);
    setError("");
    try {
      const photo = await resizePhoto(file);
      if (!JournalSchema.shape.photo.safeParse(photo).success)
        throw new Error("This photo is too large. Try a smaller one.");
      patch({ photo });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Choose another photo.");
    } finally {
      setBusy(false);
    }
  }
  async function write(payload?: Entry) {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      await request(record ? "/" + record._id : "", {
        method: !payload ? "DELETE" : record ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
          ...(record ? { "If-Match": record.version } : {}),
        },
        body: payload
          ? JSON.stringify({
              module_type: "journal_entry",
              payload,
              is_public: false,
            })
          : undefined,
      });
      changed(
        !payload ? "Entry deleted" : record ? "Entry updated" : "Entry saved",
        payload,
      );
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Couldn’t save your changes. Try again.",
      );
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  }
  function save() {
    if (!draft || busy) return;
    const parsed = JournalSchema.safeParse({ ...draft, tags: parseTags(tags) });
    if (!parsed.success) {
      const key = parsed.error.issues[0].path[0];
      setError(
        key === "tags"
          ? "Use up to 12 tags, each 40 characters or fewer."
          : key === "date"
            ? "Choose a valid date."
            : "Write at least a few words before saving.",
      );
      return;
    }
    void write(parsed.data);
  }
  const p = draft ?? record?.payload;
  return (
    <dialog
      ref={dialog}
      aria-label={draft ? (record ? "Edit entry" : "New entry") : "Read entry"}
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
      onKeyDown={(e) => {
        if (
          (e.metaKey || e.ctrlKey) &&
          e.key === "Enter" &&
          draft &&
          !confirm
        ) {
          e.preventDefault();
          save();
        }
      }}
      className="m-auto h-dvh [&_button:enabled]:cursor-pointer max-h-dvh w-full max-w-none overflow-hidden bg-zinc-900 text-zinc-50 backdrop:bg-zinc-950/75 backdrop:backdrop-blur-sm sm:h-auto sm:max-h-[90dvh] sm:max-w-2xl sm:rounded-3xl sm:border sm:border-zinc-700"
    >
      <div className="flex h-full max-h-dvh flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] sm:max-h-[90dvh]">
        <div className="flex items-center gap-1 border-b border-zinc-800 px-3 py-2 sm:px-5">
          <button
            aria-label="Close entry"
            className={tool}
            disabled={busy}
            onClick={dismiss}
          >
            <X size={20} />
          </button>
          <h2 className="mr-auto text-sm font-semibold">
            {draft ? (record ? "Edit entry" : "New entry") : "Journal entry"}
          </h2>
          {p && !confirm && (
            <>
              <button
                title={p.starred ? "Unstar entry" : "Star entry"}
                aria-label={p.starred ? "Unstar entry" : "Star entry"}
                aria-pressed={p.starred}
                disabled={busy}
                className={tool}
                onClick={() =>
                  draft
                    ? patch({ starred: !p.starred })
                    : void write({ ...p, starred: !p.starred })
                }
              >
                <Star
                  size={20}
                  className={cn(p.starred && "fill-warning text-warning")}
                />
              </button>
              {draft ? (
                <button
                  disabled={busy}
                  onClick={save}
                  className={primary}
                  title="Save (⌘/Ctrl + Enter)"
                >
                  {busy ? "Working…" : "Save"}
                </button>
              ) : (
                <button
                  disabled={busy}
                  className={primary}
                  onClick={() => {
                    setDraft(p);
                    setTags(p.tags.join(", "));
                    setError("");
                  }}
                >
                  <PenLine size={16} />
                  Edit
                </button>
              )}
            </>
          )}
        </div>
        {error && (
          <p role="alert" className="px-6 py-3 text-sm text-danger">
            {error}
          </p>
        )}
        {confirm && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-700 bg-danger/10 px-5 py-3 text-sm"
          >
            {confirm === "delete"
              ? "Permanently delete this entry?"
              : "Discard unsaved changes?"}
            <div>
              <button
                autoFocus
                className={secondary}
                disabled={busy}
                onClick={() => setConfirm(null)}
              >
                Cancel
              </button>
              <button
                disabled={busy}
                className={cn(secondary, "text-danger")}
                onClick={() => (confirm === "delete" ? void write() : close())}
              >
                {confirm === "delete" ? "Delete" : "Discard"}
              </button>
            </div>
          </div>
        )}
        <div
          inert={!!confirm || busy}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:flex-auto sm:px-8 sm:py-7"
        >
          {!p ? (
            error ? (
              <button
                className={secondary}
                onClick={() => {
                  setAttempt((n) => n + 1);
                  setError("");
                }}
              >
                Try again
              </button>
            ) : (
              <ContentListSkeleton length={3} />
            )
          ) : draft ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  aria-label="Entry date"
                  value={draft.date}
                  onChange={(e) => patch({ date: e.target.value })}
                  className={cn(
                    field,
                    "max-w-full flex-1 scheme-dark [html.light_&]:scheme-light",
                  )}
                />
                <select
                  aria-label="Entry type"
                  value={draft.kind}
                  onChange={(e) =>
                    patch({ kind: e.target.value as Entry["kind"] })
                  }
                  className={field}
                >
                  {kinds.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </div>
              <div>
                <textarea
                  rows={1}
                  value={draft.title}
                  onChange={(e) => patch({ title: e.target.value })}
                  maxLength={160}
                  aria-label="Title"
                  placeholder="Title (optional)"
                  className="block w-full field-sizing-content resize-none rounded-xl bg-transparent px-1 py-2 font-serif text-2xl placeholder:text-zinc-400 sm:text-3xl"
                />
                <textarea
                  ref={text}
                  aria-label="Journal text"
                  placeholder="What’s on your mind?"
                  className="block min-h-[clamp(10rem,26dvh,22rem)] w-full resize-y rounded-xl bg-transparent px-1 py-2 text-lg leading-8 placeholder:text-zinc-400"
                  value={draft.body}
                  maxLength={50000}
                  onChange={(e) => patch({ body: e.target.value })}
                />
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-2">
                  <label
                    className={cn(
                      secondary,
                      "relative cursor-pointer focus-within:ring-2 focus-within:ring-accent",
                    )}
                  >
                    <Camera size={17} />
                    {draft.photo ? "Replace photo" : "Add photo"}
                    <input
                      className="sr-only"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (file) void attach(file);
                      }}
                    />
                  </label>
                  <span className="text-xs text-zinc-400">
                    {draft.body.length.toLocaleString()} / 50,000
                  </span>
                </div>
              </div>
              {draft.photo && (
                <div className="flex items-center gap-2">
                  <Image
                    unoptimized
                    width={112}
                    height={80}
                    className="h-20 rounded-lg object-cover"
                    src={draft.photo}
                    alt="Attached photo"
                  />
                  <button
                    className={secondary}
                    onClick={() => patch({ photo: null })}
                  >
                    Remove photo
                  </button>
                </div>
              )}
              <fieldset>
                <legend className="mb-2 text-sm text-zinc-300">
                  How did you feel?
                </legend>
                <div className="grid grid-cols-5 gap-1 sm:gap-2">
                  {moods.map((m) => {
                    const Icon = moodIcons[m];
                    return (
                      <button
                        key={m}
                        aria-pressed={draft.mood === m}
                        className={cn(
                          "flex flex-col items-center gap-1 rounded-xl border py-2 text-xs hover:bg-zinc-800",
                          draft.mood === m
                            ? "border-accent bg-accent/10 text-accent"
                            : "border-transparent text-zinc-300",
                        )}
                        onClick={() =>
                          patch({ mood: draft.mood === m ? null : m })
                        }
                      >
                        <Icon size={22} />
                        {m}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="relative">
                  <Tag
                    size={16}
                    className="absolute left-3 top-3.5 text-zinc-400"
                  />
                  <input
                    aria-label="Tags, separated by commas"
                    className={cn(field, "w-full pl-10")}
                    value={tags}
                    onChange={(e) => setTags(e.target.value)}
                    placeholder="Tags, comma separated"
                  />
                </label>
                <label className="relative">
                  <MapPin
                    size={16}
                    className="absolute left-3 top-3.5 text-zinc-400"
                  />
                  <input
                    aria-label="Place"
                    className={cn(field, "w-full pl-10")}
                    value={draft.place}
                    onChange={(e) => patch({ place: e.target.value })}
                    maxLength={120}
                    placeholder="Place"
                  />
                </label>
              </div>
            </div>
          ) : (
            <article className="wrap-anywhere">
              <p className="text-sm text-zinc-300">
                {displayDate(p.date, { dateStyle: "full" })} · {p.kind}
                {p.mood && ` · ${p.mood}`}
              </p>
              {p.title && (
                <h3 className="mt-3 font-serif text-3xl leading-tight sm:text-4xl">
                  {p.title}
                </h3>
              )}
              {p.photo && (
                <Image
                  src={p.photo}
                  alt="Journal photo"
                  className="mt-5 h-auto max-h-[50vh] w-full rounded-xl object-contain"
                  unoptimized
                  width={1440}
                  height={1080}
                />
              )}
              <p className="mt-5 whitespace-pre-wrap font-serif text-[1.24rem] leading-[1.75] text-zinc-100">
                {p.body}
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3 text-sm text-zinc-300">
                {p.place && (
                  <span>
                    <MapPin className="mr-1 inline" size={16} />
                    {p.place}
                  </span>
                )}
                {p.tags.map((t) => (
                  <span key={t}>#{t}</span>
                ))}
              </div>
              <button
                disabled={busy}
                className={cn(secondary, "mt-5 text-danger")}
                onClick={() => setConfirm("delete")}
              >
                <Trash2 size={16} />
                Delete entry
              </button>
            </article>
          )}
        </div>
      </div>
    </dialog>
  );
}
