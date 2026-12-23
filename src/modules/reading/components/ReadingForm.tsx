"use client";

import { useState, type RefObject, type ClipboardEvent } from "react";
import Link from "@/components/shell/AdminNavigation";
import { ChevronDown, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ReadingItem, ReadingPayload, Priority } from "../types";
import { extractDomain, suggestLink, webLink, formatDate } from "../utils";

interface ReadingFormProps {
  urlRef: RefObject<HTMLInputElement | null>;
  initialData?: ReadingItem | null;
  allTypes: string[];
  defaultPriority: Priority;
  defaultType: string;
  onSubmit: (payload: ReadingPayload, id?: string) => Promise<void>;
  onCancel: () => void;
  isSubmitting: boolean;
  formError: string;
}

export function ReadingForm({
  urlRef,
  initialData,
  allTypes,
  defaultPriority,
  defaultType,
  onSubmit,
  onCancel,
  isSubmitting,
  formError,
}: ReadingFormProps) {
  const original = initialData?.payload;
  const [url, setUrl] = useState(original?.url ?? "");
  const [title, setTitle] = useState(original?.title);
  const [type, setType] = useState(original?.type);
  const [priority, setPriority] = useState(
    original?.priority ?? defaultPriority,
  );
  const [notes, setNotes] = useState(original?.notes ?? "");
  const [tags, setTags] = useState(original?.tags?.join(", ") ?? "");
  const [expanded, setExpanded] = useState(!!original);
  const [pasted, setPasted] = useState("");
  const suggestion = suggestLink(url, allTypes, defaultType);
  const suggestedTitle = pasted || suggestion.title;

  function pasteLink(event: ClipboardEvent<HTMLInputElement>) {
    const html = event.clipboardData.getData("text/html");
    if (!html) return;
    // Template contents stay inert. Only take text and an absolute web URL.
    const template = document.createElement("template");
    template.innerHTML = html;
    const links = template.content.querySelectorAll("a[href]");
    if (links.length !== 1) return;
    const href = links[0].getAttribute("href")?.trim();
    if (!href || !webLink(href) || href.length > 2048) return;
    const plain = event.clipboardData.getData("text/plain").trim();
    if (webLink(plain) && plain !== href) return;
    event.preventDefault();
    setUrl(href);
    const text = links[0].textContent.trim();
    setPasted(webLink(text) ? "" : text.slice(0, 500));
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!webLink(url) || isSubmitting) return;
        void onSubmit(
          {
            url: url.trim(),
            title: title?.trim() || suggestedTitle,
            source_domain: extractDomain(url),
            priority,
            type: type ?? suggestion.type,
            is_read: original?.is_read ?? false,
            read_at: original?.read_at,
            notes: notes.trim() || undefined,
            tags: tags
              .split(",")
              .map((t) => t.trim())
              .filter(Boolean),
          },
          initialData?._id,
        );
      }}
      className="p-5"
    >
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            {original ? "Link details" : "Add link"}
          </h2>
          {initialData && (
            <p className="text-xs text-zinc-400">
              Saved {formatDate(initialData.created_at)}
              {original?.read_at && " · Read " + formatDate(original.read_at)}
            </p>
          )}
        </div>
        <button
          type="button"
          disabled={isSubmitting}
          onClick={onCancel}
          aria-label="Close form"
          className="grid size-11 place-items-center rounded-xl hover:bg-zinc-800"
        >
          <X className="size-5" />
        </button>
      </div>
      {!original && !url && (
        <p className="text-sm text-zinc-400">
          Save web links here. For books and reading progress, use{" "}
          <Link
            prefetch={false}
            className="text-accent underline underline-offset-2"
            href="/admin/bookshelf"
          >
            Bookshelf
          </Link>
          .
        </p>
      )}
      <fieldset
        disabled={isSubmitting}
        className="grid min-w-0 gap-4 text-sm text-zinc-300 [&_label]:min-w-0 [&_:is(input,textarea,select)]:mt-1.5 [&_:is(input,textarea,select)]:min-h-11 [&_:is(input,textarea,select)]:w-full [&_:is(input,textarea,select)]:rounded-xl [&_:is(input,textarea,select)]:border [&_:is(input,textarea,select)]:border-zinc-800 [&_:is(input,textarea,select)]:bg-zinc-950 [&_:is(input,textarea,select)]:px-3 [&_:is(input,textarea,select)]:py-2 [&_:is(input,textarea,select)]:text-base [&_:is(input,textarea,select)]:text-zinc-100"
      >
        <label>
          URL
          <input
            ref={urlRef}
            id="reading-url"
            type="url"
            value={url}
            onPaste={pasteLink}
            onChange={(e) => {
              setUrl(e.target.value);
              setPasted("");
            }}
            placeholder="Paste a link"
            maxLength={2048}
            required
          />
        </label>
        {url && !webLink(url) && (
          <p className="text-xs text-danger">
            Use a link starting with https:// or http://
          </p>
        )}
        <label>
          Title
          <input
            value={title ?? suggestedTitle}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={suggestedTitle || "Suggested from the link"}
            maxLength={500}
          />
        </label>
        {!original && (
          <button
            onClick={() => setExpanded(!expanded)}
            type="button"
            aria-expanded={expanded}
            className="flex min-h-11 items-center justify-between text-left font-medium"
          >
            Details{" "}
            <span className="ml-auto mr-2 min-w-0 truncate pl-2 capitalize text-zinc-400">
              {type ?? suggestion.type} · {priority}
            </span>
            <ChevronDown className={cn("size-4", expanded && "rotate-180")} />
          </button>
        )}
        {expanded && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <label>
                Type
                <select
                  className="capitalize"
                  value={type ?? suggestion.type}
                  onChange={(e) => setType(e.target.value)}
                >
                  {Array.from(
                    new Set([...allTypes, type ?? suggestion.type]),
                  ).map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Priority
                <select
                  className="capitalize"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as Priority)}
                >
                  {["high", "medium", "low"].map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Tags
              <input
                placeholder="Separate with commas"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
              />
            </label>
            <label>
              Notes
              <textarea
                rows={3}
                maxLength={5000}
                placeholder="Why did you save this?"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </label>
          </>
        )}
        {formError && (
          <p role="alert" className="text-sm text-danger">
            {formError}
          </p>
        )}
        <button
          type="submit"
          disabled={!webLink(url)}
          className="min-h-11 rounded-xl bg-zinc-50 px-4 font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-50"
        >
          {isSubmitting ? "Saving…" : original ? "Save changes" : "Save link"}
        </button>
      </fieldset>
    </form>
  );
}
