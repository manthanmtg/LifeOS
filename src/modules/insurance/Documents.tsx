"use client";

import {
  useEffect,
  useRef,
  useState,
  type RefObject,
  type FormEvent,
} from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Download,
  FileText,
  FolderPlus,
  Link2,
  Pencil,
  Search,
  Trash2,
} from "lucide-react";
import DocPreview from "@/components/ui/DocPreview";
import DocumentUpload, { readAsBase64 } from "@/components/ui/DocumentUpload";
import {
  uploadPartBytes,
  maxFileMiB,
  documentsOf,
  categoryNames,
  permanentCategories,
  type DocumentWrite,
  type PolicyDocument,
} from "@/lib/insurance/documents";
import type { Item } from "@/lib/insurance/model";
import { cn } from "@/lib/utils";
import { PolicySelect, field, primary, secondary, dateLabel } from "./shared";

type FileDoc = Extract<PolicyDocument, { kind: "file" }>;
const icon =
  "inline-grid size-11 place-items-center rounded-xl hover:bg-zinc-800 text-zinc-300 hover:text-zinc-50";
const endpoint = (id: string) => "/api/insurance/" + id + "/documents";
const fileUrl = (id: string, doc: FileDoc) =>
  endpoint(id) + "?documentId=" + doc.id;
function Preview({
  id,
  doc,
  portalTarget,
  close,
  navigation,
}: {
  id: string;
  doc: FileDoc;
  portalTarget: HTMLElement;
  close: () => void;
  navigation?: React.ComponentProps<typeof DocPreview>["navigation"];
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let url: string | undefined;
    async function load() {
      const res = await fetch(fileUrl(id, doc), {
        signal: controller.signal,
        cache: "no-store",
      });
      if (!res.ok) throw new Error();
      const bytes = await res.blob();
      if (bytes.size !== doc.size || bytes.type !== doc.contentType)
        throw new Error();
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(bytes);
      setSrc(url);
    }
    load().catch(() => {
      if (!controller.signal.aborted)
        setError(
          "Could not open this file. Check your connection and try again.",
        );
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, doc, attempt]);
  return (
    <DocPreview
      portalTarget={portalTarget}
      displayName={doc.name}
      filename={doc.filename}
      contentType={doc.contentType}
      size={doc.size}
      src={src}
      loading={!src && !error}
      error={error}
      onRetry={() => {
        setError("");
        retry((n) => n + 1);
      }}
      navigation={navigation}
      onClose={close}
    />
  );
}
type Editor =
  | "create-category"
  | "rename-category"
  | "add-link"
  | PolicyDocument;
export function Documents({
  item,
  initialDocument,
  busy,
  setBusy,
  dirty,
  onChange,
  onBack,
}: {
  item: Item;
  initialDocument?: string;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  dirty: RefObject<boolean>;
  onChange: (saved: Item) => void;
  onBack: () => void;
}) {
  const p = item.payload,
    docs = documentsOf(p),
    categories = categoryNames(p);
  const initial = docs.find((d) => d.id === initialDocument);
  const [portal, setPortal] = useState<HTMLDivElement | null>(null);
  const [category, setCategory] = useState<string>(
    initial?.category ?? categories[0],
  );
  const [editor, edit] = useState<Editor | undefined>(
    initial?.kind === "link" ? initial : undefined,
  );
  const [search, setSearch] = useState("");
  const [preview, setPreview] = useState(
    initial?.kind === "file" ? initial.id : undefined,
  );
  const [error, setError] = useState(
    initialDocument && !initial ? "This document is no longer available." : "",
  );
  const version = useRef(item.version);
  const custom = p.documentCategories?.includes(category);
  const query = search.trim().toLowerCase();
  const results = docs.filter((d) =>
    query
      ? [d.name, d.category, d.kind === "file" ? d.filename : ""].some((s) =>
          s.toLowerCase().includes(query),
        )
      : d.category === category,
  );
  const files = results.filter((d) => d.kind === "file"),
    index = files.findIndex((d) => d.id === preview);
  const current = typeof editor === "object" ? editor : undefined;
  const folder = editor === "create-category" || editor === "rename-category";
  const link = editor === "add-link" || current?.kind === "link";
  function reset() {
    dirty.current = false;
    edit(undefined);
    setError("");
  }
  async function post(action: DocumentWrite, input: object) {
    const response = await fetch(endpoint(item._id), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "If-Match": version.current,
      },
      body: JSON.stringify({ action, input }),
    });
    if (response.status === 413)
      throw new Error(
        "The server rejected the upload size. Check the server or proxy request limit.",
      );
    const result = await response.json();
    if (!response.ok || !result.success)
      throw new Error(result.error || "Could not save changes.");
    return { status: response.status, data: result.data };
  }
  async function write(action: DocumentWrite, input: object) {
    const result = await post(action, input);
    if (result.status !== 200 || !result.data?.payload)
      throw new Error(
        "Upload completion was not confirmed. Check the policy before retrying.",
      );
    // The shared drop zone sends files sequentially, including across renders.
    version.current = result.data.version;
    onChange({
      _id: item._id,
      version: version.current,
      payload: result.data.payload,
    });
  }
  async function upload(
    file: File,
    reportProgress: (sentBytes: number) => void,
  ) {
    const total = file.size;
    if (!total) throw new Error("Choose a non-empty file.");
    const metadata = {
      filename: file.name,
      content_type: file.type || "application/octet-stream",
      category,
    };
    if (total <= uploadPartBytes)
      return write("upload-document", {
        ...metadata,
        data: await readAsBase64(file),
      });
    let uploadId: string | undefined;
    for (let offset = 0; offset < total; offset += uploadPartBytes) {
      const end = Math.min(offset + uploadPartBytes, total);
      const part = {
        ...metadata,
        data: await readAsBase64(file.slice(offset, end)),
        chunk: { offset, total, uploadId },
      };
      if (end === total) return write("upload-document", part);
      const result = await post("upload-document", part);
      if (
        result.status !== 202 ||
        !result.data?.uploadId ||
        (uploadId && result.data.uploadId !== uploadId) ||
        result.data.nextOffset !== end
      )
        throw new Error(
          "Could not confirm the uploaded part. Reload and try again.",
        );
      uploadId = result.data.uploadId;
      reportProgress(end);
    }
  }
  async function save(action: DocumentWrite, input: object, next: string) {
    setBusy(true);
    setError("");
    try {
      await write(action, input);
      reset();
      setSearch("");
      setCategory(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save changes.");
    } finally {
      setBusy(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    if (editor === "create-category" || editor === "rename-category") {
      const name = String(values.name).trim();
      void save(
        editor,
        editor === "rename-category" ? { category, name } : { name },
        name,
      );
    } else {
      void save(
        current ? "update-document" : "add-link",
        current ? { ...values, documentId: current.id } : values,
        String(values.category),
      );
    }
  }
  return (
    <div className="space-y-4 px-4 pb-6 pt-2 sm:px-6" ref={setPortal}>
      <button
        className="flex min-h-11 items-center gap-2 text-left text-sm font-medium text-zinc-300 hover:text-accent"
        disabled={busy}
        onClick={onBack}
      >
        <ArrowLeft size={16} className="shrink-0" />
        {p.name}
      </button>
      {error && (
        <p role="alert" className="text-danger text-sm">
          {error}
        </p>
      )}
      {editor ? (
        <form
          onSubmit={submit}
          onChange={() => {
            dirty.current = true;
          }}
        >
          <fieldset
            disabled={busy}
            className="min-w-0 space-y-4 rounded-2xl border border-zinc-800 p-4 text-sm"
          >
            <h3 className="font-semibold text-base">
              {folder
                ? editor === "create-category"
                  ? "New category"
                  : "Rename category"
                : current
                  ? "Edit document"
                  : "Add link"}
            </h3>
            <label className="block space-y-1">
              <span>{folder ? "Category name" : "Document name"}</span>
              <input
                className={field}
                name="name"
                required
                maxLength={folder ? 60 : 255}
                defaultValue={
                  current?.name ??
                  (editor === "rename-category" ? category : "")
                }
                placeholder={
                  folder ? "Tax certificates" : "Annual premium receipt"
                }
              />
            </label>
            {link && (
              <label className="block space-y-1">
                <span>HTTPS link</span>
                <input
                  name="url"
                  type="url"
                  placeholder="https://…"
                  required
                  pattern="https://.+"
                  maxLength={2048}
                  className={field}
                  defaultValue={current?.kind === "link" ? current.url : ""}
                />
              </label>
            )}
            {!folder && (
              <label className="block space-y-1">
                <span>Category</span>
                <PolicySelect
                  name="category"
                  defaultValue={current?.category ?? category}
                >
                  {categories.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </PolicySelect>
              </label>
            )}
            {current?.kind === "link" && (
              <a
                href={current.url}
                rel="noopener noreferrer"
                target="_blank"
                className="inline-flex items-center gap-1 min-h-11 text-accent"
              >
                Open saved link <ArrowUpRight size={16} />
              </a>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              {current && (
                <button
                  type="button"
                  aria-label="Delete document"
                  title="Delete document"
                  className={cn(icon, "mr-auto text-danger")}
                  onClick={() => {
                    if (confirm("Permanently delete “" + current.name + "”?"))
                      void save(
                        "delete-document",
                        { documentId: current.id },
                        current.category,
                      );
                  }}
                >
                  <Trash2 size={17} />
                </button>
              )}
              <button type="button" className={secondary} onClick={reset}>
                Cancel
              </button>
              <button className={primary} type="submit">
                {busy ? "Saving…" : folder ? "Save category" : "Save document"}
              </button>
            </div>
          </fieldset>
        </form>
      ) : (
        <>
          <fieldset disabled={busy} className="min-w-0 space-y-4">
            <div
              className="flex gap-2 flex-wrap max-h-56 overflow-y-auto py-1"
              aria-label="Document categories"
            >
              {categories.map((c) => (
                <button
                  key={c}
                  className={cn(
                    secondary,
                    "max-w-full px-3",
                    category === c &&
                      !query &&
                      "border-accent/60 text-accent bg-accent/10",
                  )}
                  aria-pressed={category === c && !query}
                  onClick={() => {
                    setCategory(c);
                    setSearch("");
                    setError("");
                  }}
                >
                  <span>{c}</span>
                  <span className="text-xs tabular-nums">
                    {docs.filter((d) => d.category === c).length}
                  </span>
                </button>
              ))}
              <button
                className={cn(
                  secondary,
                  "border-dashed border-zinc-700 px-3 text-zinc-300",
                )}
                aria-label="New category"
                title="New category"
                onClick={() => edit("create-category")}
              >
                <FolderPlus size={17} />
                New category
              </button>
            </div>
            <div className="relative">
              <Search
                size={16}
                className="absolute top-3.5 left-3 text-zinc-400"
              />
              <input
                className={cn(field, "pl-10")}
                type="search"
                aria-label="Search all documents"
                placeholder="Search all documents"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            {!query && (
              <div className="flex flex-wrap items-center gap-1">
                <h3 className="flex-auto font-semibold min-w-24">{category}</h3>
                {custom && (
                  <>
                    <button
                      className={icon}
                      aria-label="Rename category"
                      title="Rename category"
                      onClick={() => edit("rename-category")}
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      className={cn(icon, "hover:text-danger")}
                      aria-label="Delete category"
                      title="Delete category"
                      onClick={() => {
                        if (
                          confirm(
                            "Delete “" +
                              category +
                              "” and move its documents to Other?",
                          )
                        )
                          void save(
                            "delete-category",
                            { category },
                            permanentCategories[2],
                          );
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </>
                )}
                <button
                  className={cn(secondary, "ml-auto px-3")}
                  onClick={() => edit("add-link")}
                >
                  <Link2 size={16} />
                  Add link
                </button>
              </div>
            )}
          </fieldset>
          {!query && (
            <DocumentUpload
              variant="compact"
              inputLabel="Upload documents"
              prompt="Choose files or drop them here"
              maxFileMiB={maxFileMiB}
              helpText={`${maxFileMiB} MiB per file · Use the pencil to rename or move`}
              onUploadingChange={setBusy}
              onUploadFile={upload}
            />
          )}
          <ul className="divide-y divide-zinc-800">
            {results.map((d) => {
              const label = (
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-medium">{d.name}</span>
                  <span className="mt-1 block text-xs leading-5 text-zinc-400">
                    {query && d.category + " · "}
                    {d.kind === "file"
                      ? (d.filename !== d.name ? d.filename + " · " : "") +
                        (d.size >= 1024 * 1024
                          ? `${Number((d.size / (1024 * 1024)).toFixed(2))} MiB`
                          : `${Math.ceil(d.size / 1024)} KiB`)
                      : new URL(d.url).hostname}
                    {d.addedAt && " · " + dateLabel(d.addedAt.slice(0, 10))}
                  </span>
                </span>
              );
              return (
                <li key={d.id} className="flex items-center gap-1 py-3">
                  <div className="hidden sm:grid size-10 shrink-0 place-items-center text-accent bg-accent/10 rounded-xl mr-2">
                    {d.kind === "file" ? (
                      <FileText size={18} />
                    ) : (
                      <Link2 size={18} />
                    )}
                  </div>
                  {d.kind === "file" ? (
                    <>
                      <button
                        title="Preview document"
                        className="flex-1 min-w-0 text-left min-h-11 hover:text-accent"
                        disabled={busy}
                        onClick={() => setPreview(d.id)}
                      >
                        {label}
                      </button>
                      <a
                        href={fileUrl(item._id, d)}
                        download={d.filename}
                        className={icon}
                        title="Download"
                        aria-label={"Download " + d.name}
                      >
                        <Download size={18} />
                      </a>
                    </>
                  ) : (
                    <a
                      href={d.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex flex-1 min-w-0 items-center gap-2 min-h-11 hover:text-accent"
                    >
                      {label}
                      <ArrowUpRight size={18} className="mx-3 shrink-0" />
                    </a>
                  )}
                  <button
                    disabled={busy}
                    className={icon}
                    title="Edit document"
                    aria-label={"Edit " + d.name}
                    onClick={() => edit(d)}
                  >
                    <Pencil size={16} />
                  </button>
                </li>
              );
            })}
          </ul>
          {!results.length && (
            <p className="pb-3 text-center text-sm text-zinc-400">
              {query
                ? "No matching documents."
                : "No documents in this category yet."}
            </p>
          )}
        </>
      )}
      {portal && index >= 0 && (
        <Preview
          key={preview}
          id={item._id}
          doc={files[index]}
          portalTarget={portal}
          close={() => setPreview(undefined)}
          navigation={
            files.length > 1
              ? {
                  current: index + 1,
                  total: files.length,
                  itemLabel: "document",
                  onPrevious: () => setPreview(files[index - 1].id),
                  onNext: () => setPreview(files[index + 1].id),
                }
              : undefined
          }
        />
      )}
    </div>
  );
}
