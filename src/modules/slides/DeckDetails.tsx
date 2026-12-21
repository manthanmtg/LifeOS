"use client";
import { useMemo, useState } from "react";
import { Copy, Globe, Lock, Pencil, Trash2, X } from "lucide-react";
import Dialog from "@/components/ui/Dialog";
import { cn } from "@/lib/utils";
import { MarpStage } from "./MarpStage";
import { useMarp } from "./useMarp";
import { readMarkdown } from "./marp-source";
import { DeckPreview } from "./DeckPreview";
import DeckCover from "./DeckCover";
import {
  button,
  primary,
  modified,
  size,
  embedMarkup,
  visibility,
} from "./library";
import { FORMAT_LABELS, VISIBILITY_LABELS, type DeckItem } from "./types";

export default function DeckDetails({
  deck,
  edit,
  close,
  update,
  remove,
}: {
  deck: DeckItem;
  edit: () => void;
  close: () => void;
  update: (item: DeckItem) => void;
  remove: () => void;
}) {
  const [confirm, setConfirm] = useState<
    "publish" | "private" | "delete" | null
  >(null);
  const [saving, setSaving] = useState(false);
  const [error, fail] = useState("");
  const [copied, setCopied] = useState(false);
  const p = deck.payload;
  const file = p.deck_url?.startsWith("data:");
  const isMarp = p.format === "marp";
  const markdown = useMemo(
    () => (isMarp ? readMarkdown(p.deck_url) : ""),
    [isMarp, p.deck_url],
  );
  const preview = useMarp(markdown);
  const access = visibility(deck);
  const newPublic = confirm === "publish";
  async function change() {
    if (!confirm || saving) return;
    setSaving(true);
    fail("");
    const payload: DeckItem["payload"] = {
      ...p,
      visibility: newPublic ? "public" : "private",
    };
    try {
      const res = await fetch(
        "/api/content/" + deck._id,
        confirm === "delete"
          ? { method: "DELETE" }
          : {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ payload, is_public: newPublic }),
            },
      );
      const result = await res.json();
      if (!res.ok || !result.data?.success) throw new Error();
      if (confirm === "delete") remove();
      else
        update({
          ...deck,
          payload,
          is_public: newPublic,
          updated_at: new Date().toISOString(),
        });
    } catch {
      fail("Couldn’t apply this change. Please try again.");
      setSaving(false);
    }
  }
  async function copy() {
    fail("");
    try {
      const code = embedMarkup(deck, preview.deck);
      if (!code) throw new Error();
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      fail("Couldn’t copy the code. Check your clipboard permissions.");
    }
  }
  return (
    <Dialog
      isOpen
      aria-labelledby="deck-details"
      onClose={() => {
        if (!saving) close();
      }}
      className="max-w-lg rounded-2xl bg-(--surface) text-zinc-50"
    >
      <header className="flex items-center justify-between gap-3 border-b border-zinc-800 px-5 py-2">
        <h2 id="deck-details" className="truncate text-lg font-semibold">
          {p.title}
        </h2>
        <button
          aria-label="Close details"
          onClick={close}
          disabled={saving}
          className={button}
        >
          <X className="size-5" />
        </button>
      </header>
      <div className="max-h-[calc(100dvh-9rem)] space-y-4 overflow-y-auto p-5 text-sm">
        {confirm ? (
          <div role="group" className="space-y-3">
            <p>
              {confirm === "delete"
                ? "Permanently delete this deck? This cannot be undone."
                : newPublic
                  ? isMarp
                    ? "Make this deck and its Markdown, including speaker notes, accessible to anyone?"
                    : "Make this deck and its source accessible to anyone?"
                  : "Remove public access to this deck? Copies already shared will still work."}
            </p>
            <div className="flex justify-end gap-2">
              <button
                className={button}
                disabled={saving}
                onClick={() => {
                  fail("");
                  setConfirm(null);
                }}
              >
                Cancel
              </button>
              <button
                disabled={saving}
                onClick={change}
                className={
                  confirm === "delete"
                    ? cn(button, "bg-danger/10 text-danger hover:bg-danger/20")
                    : primary
                }
              >
                {saving
                  ? "Saving…"
                  : confirm === "delete"
                    ? "Delete permanently"
                    : newPublic
                      ? "Publish"
                      : "Make private"}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="overflow-hidden rounded-xl">
              {isMarp ? (
                <MarpStage
                  {...preview}
                  title={p.title}
                  notes
                  source={markdown ? p : undefined}
                />
              ) : file && p.format === "html" ? (
                <DeckPreview deck={deck} className="aspect-video w-full" />
              ) : (
                <DeckCover deck={deck} />
              )}
            </div>
            <div className="space-y-1 [overflow-wrap:anywhere]">
              <p className="font-semibold">
                {FORMAT_LABELS[p.format]} · {VISIBILITY_LABELS[access]} ·{" "}
                {modified(deck)}
              </p>
              {p.file_name && (
                <p>
                  {p.file_name}
                  {p.file_size ? " · " + size(p.file_size) : ""}
                </p>
              )}
              <p className="text-zinc-400">
                {[p.folder, p.author, p.topic].filter(Boolean).join(" · ")}
              </p>
              {p.description && (
                <p className="whitespace-pre-wrap">{p.description}</p>
              )}
              {!!p.tags.length && (
                <p className="text-zinc-300">
                  {p.tags.map((t) => "#" + t).join(" ")}
                </p>
              )}
            </div>
            {p.embed_enabled &&
              deck.is_public &&
              p.deck_url &&
              !(file && p.format === "pptx") && (
                <div className="rounded-xl bg-accent/10 p-3">
                  <p className="text-xs">
                    {file
                      ? "Embed code includes a copy of this file. Changing visibility later will not revoke that copy."
                      : "This embeds the original URL. The provider must allow embedding."}
                  </p>
                  <button
                    className={button}
                    onClick={copy}
                    disabled={isMarp && !preview.deck}
                  >
                    <Copy className="size-4" />
                    {copied ? "Copied" : "Copy embed code"}
                  </button>
                </div>
              )}
            <div className="flex flex-wrap items-center gap-1 border-t border-zinc-800 pt-3">
              <button
                className={cn(button, "mr-auto text-danger")}
                aria-label="Delete deck"
                onClick={() => setConfirm("delete")}
              >
                <Trash2 className="size-4" />
              </button>
              <button
                className={button}
                onClick={() =>
                  setConfirm(deck.is_public ? "private" : "publish")
                }
              >
                {deck.is_public ? (
                  <>
                    <Lock className="size-4" />
                    Make private
                  </>
                ) : (
                  <>
                    <Globe className="size-4" />
                    Make public
                  </>
                )}
              </button>
              <button className={primary} onClick={edit}>
                <Pencil className="size-4" />
                Edit
              </button>
            </div>
          </>
        )}
        {error && (
          <p role="alert" className="rounded-xl bg-danger/10 p-2">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}
