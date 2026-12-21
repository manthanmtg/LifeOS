"use client";
import { useRef, useState, type FormEvent } from "react";
import { MarpEditor, starter } from "./MarpEditor";
import { useMarp } from "./useMarp";
import { markdownName, readMarkdown } from "./marp-source";
import {
  FileText,
  SquarePen,
  Link2,
  Presentation,
  Upload,
  X,
} from "lucide-react";
import Dialog from "@/components/ui/Dialog";
import { cn } from "@/lib/utils";
import {
  LINK_FORMATS,
  FORMAT_LABELS,
  VISIBILITIES,
  VISIBILITY_LABELS,
  type DeckItem,
} from "./types";
import {
  button,
  field,
  label,
  pair,
  primary,
  size,
  visibility,
} from "./library";

interface Props {
  editingDeck: DeckItem | null;
  folders: string[];
  onCancel: () => void;
  onSaved: (item: DeckItem) => void;
}
type Format = DeckItem["payload"]["format"];
const uploads: Record<string, Format> = {
  md: "marp",
  markdown: "marp",
  marp: "marp",
  pdf: "pdf",
  html: "html",
  htm: "html",
  ppt: "pptx",
  pptx: "pptx",
};
function readFile(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () =>
      reject(new Error("Unable to read this file. Choose it again."));
    reader.readAsDataURL(file);
  });
}
export function DeckForm({ editingDeck, folders, onCancel, onSaved }: Props) {
  const p = editingDeck?.payload;
  const existingMarp = p?.format === "marp";
  const [markdown, setMarkdown] = useState(() =>
    existingMarp ? readMarkdown(p.deck_url) : starter,
  );
  const [markdownFile, setMarkdownFile] = useState(
    existingMarp ? p.file_name : undefined,
  );
  const [reading, setReading] = useState(false);
  const original =
    !existingMarp && p?.deck_url?.startsWith("data:") ? p.deck_url : "";
  const [source, choose] = useState<"link" | "file" | "marp">(
    existingMarp ? "marp" : original ? "file" : "link",
  );
  const writing = source === "marp";
  const preview = useMarp(writing ? markdown : "");
  const renderBlocked = writing && (!preview.deck || preview.pending);
  const uploading = source === "file";
  const [title, setTitle] = useState(p?.title ?? "");
  const [link, setLink] = useState(
    existingMarp || original ? "" : (p?.deck_url ?? ""),
  );
  const [format, setFormat] = useState<Format>(
    existingMarp || original ? "url" : (p?.format ?? "url"),
  );
  const [access, setAccess] = useState<DeckItem["payload"]["visibility"]>(
    editingDeck ? visibility(editingDeck) : "private",
  );
  const [file, setFile] = useState<File>();
  const [dragging, drag] = useState(false);
  const [saving, save] = useState(false);
  const [error, fail] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const uploadFormat = file
    ? uploads[file.name.split(".").pop()!.toLowerCase()]
    : p?.format;
  async function selectFile(f?: File) {
    if (!f || reading) return;
    const extension = f.name.split(".").pop()!.toLowerCase();
    if (!f.name.includes(".") || !Object.hasOwn(uploads, extension))
      return fail("Choose Markdown, PDF, PowerPoint or HTML.");
    if (!f.size || f.size > 10 * 1024 * 1024)
      return fail("Choose a non-empty file up to 10 MB.");
    if (f.name.length > 255)
      return fail("Keep the filename under 256 characters.");
    if (uploads[extension] === "marp") {
      setReading(true);
      try {
        const value = readMarkdown(
          await readFile(new Blob([f], { type: "text/markdown" })),
        );
        if (!value.trim())
          return fail("Choose a non-empty UTF-8 Markdown file.");
        setMarkdown(value);
        setMarkdownFile(f.name);
        choose("marp");
      } catch {
        return fail("Couldn’t read the Markdown file.");
      } finally {
        setReading(false);
      }
    } else setFile(f);
    fail("");
    if (!title.trim())
      setTitle(
        f.name
          .slice(0, f.name.lastIndexOf("."))
          .replaceAll("_", " ")
          .slice(0, 200),
      );
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving || reading || renderBlocked) return;
    const form = new FormData(e.currentTarget);
    const text = (key: string) =>
      String(form.get(key) ?? "").trim() || undefined;
    const tags = (text("tags") ?? "")
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean);
    if (!title.trim()) return fail("Title is required.");
    if (tags.length > 20) return fail("Use 20 tags or fewer.");
    if (tags.some((tag) => tag.length > 50))
      return fail("Keep each tag to 50 characters or fewer.");
    if (uploading && !file && !original)
      return fail("Select a file to upload.");
    if (source === "link" && !/^https?:\/\//i.test(link.trim()))
      return fail("Use an http or https deck URL.");
    const thumbnail = text("thumbnail");
    if (thumbnail && !/^https?:\/\//i.test(thumbnail))
      return fail("Use an http or https thumbnail URL.");
    save(true);
    fail("");
    try {
      const md = writing
        ? new Blob([markdown], { type: "text/markdown" })
        : undefined;
      const payload: DeckItem["payload"] = {
        title: title.trim(),
        description: text("description"),
        tags,
        folder: text("folder"),
        author: text("author"),
        topic: text("topic"),
        thumbnail_url: thumbnail,
        format: md ? "marp" : uploading ? (uploadFormat ?? "html") : format,
        visibility: access,
        embed_enabled: form.has("embed"),
        deck_url: md
          ? await readFile(md)
          : uploading
            ? file
              ? await readFile(file)
              : original
            : link.trim(),
        file_name: md
          ? (markdownFile ?? markdownName(title))
          : uploading
            ? (file?.name ?? p?.file_name)
            : undefined,
        file_size: md
          ? md.size
          : uploading
            ? (file?.size ?? p?.file_size)
            : undefined,
      };
      const body = { payload, is_public: access === "public" };
      const response = await fetch(
        editingDeck ? "/api/content/" + editingDeck._id : "/api/content",
        {
          method: editingDeck ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            editingDeck ? body : { module_type: "deck", ...body },
          ),
        },
      );
      const result = await response.json();
      if (
        !response.ok ||
        !(editingDeck ? result.data?.success : result.data?._id)
      )
        throw new Error(result.error || "Unable to save this deck.");
      onSaved(
        editingDeck
          ? { ...editingDeck, ...body, updated_at: new Date().toISOString() }
          : result.data,
      );
    } catch (cause) {
      fail(
        cause instanceof Error
          ? cause.message
          : "Couldn’t save this deck. Please retry.",
      );
      save(false);
    }
  }
  return (
    <Dialog
      isOpen
      initialFocusRef={input}
      aria-labelledby="deck-form-title"
      closeOnBackdrop={false}
      onClose={() => {
        if (!saving) onCancel();
      }}
      className={cn(
        "rounded-2xl bg-(--surface) text-zinc-50",
        writing ? "max-w-6xl" : "max-w-xl",
      )}
    >
      <form
        onSubmit={submit}
        className="flex max-h-[calc(100dvh-3rem)] flex-col"
      >
        <header className="flex shrink-0 items-center gap-3 bg-(--ink-panel) px-4 py-3 text-(--ink-text) sm:px-6">
          <Presentation className="size-5 text-(--ink-chart)" />
          <h2 id="deck-form-title" className="flex-1 text-lg font-semibold">
            {editingDeck ? "Edit deck" : "New deck"}
          </h2>
          <button
            type="button"
            aria-label="Close form"
            disabled={saving}
            onClick={onCancel}
            className="grid size-11 place-items-center rounded-xl hover:bg-(--ink-text)/10"
          >
            <X className="size-5" />
          </button>
        </header>
        <div className="space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
          <label className={label}>
            Title
            <input
              className={field}
              ref={input}
              required
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Presentation title"
            />
          </label>
          <div className="space-y-3">
            <div
              role="group"
              aria-label="Deck source"
              className="grid grid-cols-3 gap-1 rounded-xl bg-zinc-800/60 p-1"
            >
              {(["link", "file", "marp"] as const).map((v) => (
                <button
                  type="button"
                  key={v}
                  disabled={reading}
                  aria-label={v === "file" ? "Upload file" : undefined}
                  aria-pressed={source === v}
                  onClick={() => {
                    choose(v);
                    fail("");
                  }}
                  className={cn(
                    button,
                    "max-sm:gap-1 max-sm:px-1",
                    source === v &&
                      "bg-(--surface) shadow-sm hover:bg-(--surface)",
                  )}
                >
                  {v === "marp" ? (
                    <>
                      <SquarePen className="size-4" />
                      Marp
                    </>
                  ) : v === "file" ? (
                    <>
                      <Upload className="size-4" />
                      <span>
                        Upload<span className="max-sm:sr-only"> file</span>
                      </span>
                    </>
                  ) : (
                    <>
                      <Link2 className="size-4" />
                      Link
                    </>
                  )}
                </button>
              ))}
            </div>
            {writing ? (
              <MarpEditor
                title={title}
                source={markdown}
                change={setMarkdown}
                {...preview}
              />
            ) : uploading ? (
              <label
                className={cn(
                  "relative flex min-h-32 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed px-3 py-4 text-center text-sm focus-within:ring-2 focus-within:ring-accent",
                  dragging
                    ? "border-accent bg-accent/10"
                    : "border-zinc-600 bg-accent/5",
                )}
                onDragOver={(e) => {
                  e.preventDefault();
                  drag(true);
                }}
                onDragLeave={() => drag(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  drag(false);
                  selectFile(e.dataTransfer.files[0]);
                }}
              >
                <input
                  className="absolute inset-0 size-full cursor-pointer opacity-0"
                  aria-label="Choose deck file"
                  type="file"
                  accept=".md,.markdown,.marp,.pdf,.pptx,.ppt,.html,.htm"
                  onChange={(e) => {
                    selectFile(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
                {file || original ? (
                  <>
                    <FileText className="size-6 text-accent" />
                    <strong className="max-w-full truncate">
                      {file?.name || p?.file_name || "Uploaded deck"}
                    </strong>
                    <span className="text-xs text-zinc-400">
                      {file
                        ? size(file.size)
                        : p?.file_size
                          ? size(p.file_size)
                          : FORMAT_LABELS[p!.format]}{" "}
                      · Choose a replacement
                    </span>
                  </>
                ) : (
                  <>
                    <Upload className="size-6 text-accent" />
                    <strong>Drop a deck here or browse</strong>
                    <span className="text-xs text-zinc-400">
                      Markdown, PDF, PowerPoint or HTML · Up to 10 MB
                    </span>
                  </>
                )}
              </label>
            ) : (
              <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
                <label className={label}>
                  Deck URL
                  <input
                    className={field}
                    type="url"
                    required
                    value={link}
                    onChange={(e) => setLink(e.target.value)}
                    placeholder="https://…"
                  />
                </label>
                <label className={label}>
                  Format
                  <select
                    className={field}
                    value={format}
                    onChange={(e) => setFormat(e.target.value as Format)}
                  >
                    {LINK_FORMATS.map((f) => (
                      <option key={f} value={f}>
                        {FORMAT_LABELS[f]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
          </div>
          <div className={pair}>
            <label className={label}>
              Folder
              <input
                name="folder"
                list="deck-folders"
                defaultValue={p?.folder}
                maxLength={100}
                placeholder="Choose or create"
                className={field}
              />
            </label>
            <datalist id="deck-folders">
              {folders.map((f) => (
                <option value={f} key={f} />
              ))}
            </datalist>
            <label className={label}>
              Visibility
              <select
                value={access}
                className={field}
                onChange={(e) => setAccess(e.target.value as typeof access)}
              >
                {VISIBILITIES.map((v) => (
                  <option key={v} value={v}>
                    {VISIBILITY_LABELS[v]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {access !== "private" && (
            <p className="text-xs text-zinc-300">
              {access === "public"
                ? writing
                  ? "Anyone can download the Markdown, including speaker notes."
                  : "Anyone can access this deck once saved."
                : "Unlisted. LifeOS still requires admin access to open this deck."}
            </p>
          )}
          <label className={label}>
            Tags
            <input
              name="tags"
              className={field}
              defaultValue={p?.tags.join(", ")}
              placeholder="Separate tags with commas"
            />
          </label>
          <details className="border-t border-zinc-800">
            <summary className="cursor-pointer py-3 text-sm font-semibold">
              Description, author, cover & embedding
            </summary>
            <div className="space-y-3">
              <label className={label}>
                Description
                <textarea
                  name="description"
                  rows={3}
                  className={cn(field, "py-2")}
                  maxLength={1000}
                  defaultValue={p?.description}
                />
              </label>
              <div className={pair}>
                <label className={label}>
                  Author
                  <input
                    name="author"
                    className={field}
                    maxLength={100}
                    defaultValue={p?.author}
                  />
                </label>
                <label className={label}>
                  Topic
                  <input
                    name="topic"
                    className={field}
                    maxLength={100}
                    defaultValue={p?.topic}
                  />
                </label>
              </div>
              <label className={label}>
                Thumbnail URL
                <input
                  type="url"
                  name="thumbnail"
                  className={field}
                  maxLength={500}
                  defaultValue={p?.thumbnail_url}
                  placeholder="https://…"
                />
              </label>
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-accent"
                  name="embed"
                  defaultChecked={p?.embed_enabled}
                />
                Enable embed code when public
              </label>
            </div>
          </details>
        </div>
        <footer className="shrink-0 border-t border-zinc-800 px-4 py-3 sm:px-6">
          {error && (
            <p
              role="alert"
              className="mb-2 rounded-xl bg-danger/10 p-2 text-sm"
            >
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className={button}
              disabled={saving}
              onClick={onCancel}
            >
              Cancel
            </button>
            <button
              type="submit"
              className={primary}
              disabled={saving || reading || renderBlocked}
            >
              {saving
                ? "Saving…"
                : editingDeck
                  ? "Save changes"
                  : "Create deck"}
            </button>
          </div>
        </footer>
      </form>
    </Dialog>
  );
}
