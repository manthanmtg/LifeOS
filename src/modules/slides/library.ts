import type { MarpDeck } from "./marp-render";
import { marpDocument } from "./marp-document";
import { cn } from "@/lib/utils";
import type { DeckItem } from "./types";

export const panel =
  "rounded-2xl border border-zinc-800 bg-(--surface) shadow-(--elevation)";
export const button =
  "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium text-zinc-200 hover:bg-zinc-800/60 disabled:opacity-50";
export const primary = cn(
  button,
  "bg-zinc-50 px-4 font-semibold text-zinc-950 hover:bg-zinc-200",
);
export const field =
  "min-h-11 w-full min-w-0 rounded-xl border border-zinc-700 bg-(--surface) px-3 text-base font-normal text-zinc-50 placeholder:text-zinc-400 focus:border-accent sm:text-sm";
export const label =
  "grid min-w-0 content-start gap-1.5 text-sm font-medium text-zinc-200";
export const pair = "grid gap-3 min-[420px]:grid-cols-2";
const date = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
export function modified(item: DeckItem) {
  return date.format(new Date(item.updated_at || item.created_at));
}
export function size(bytes: number) {
  return bytes >= 1048576
    ? (bytes / 1048576).toFixed(1) + " MB"
    : Math.ceil(bytes / 1024) + " KB";
}
export function visibility(deck: DeckItem) {
  return deck.is_public
    ? "public"
    : deck.payload.visibility === "link_only"
      ? "link_only"
      : "private";
}
export async function fetchDeck(
  id: string,
  signal?: AbortSignal,
): Promise<DeckItem> {
  const res = await fetch("/api/content/" + id, { signal, cache: "no-store" });
  const { data } = await res.json();
  if (!res.ok || data?._id !== id || data?.module_type !== "deck")
    throw new Error(
      "This deck couldn’t be opened. Refresh the library and try again.",
    );
  return data;
}
export const initialFilters = {
  query: "",
  folder: "",
  format: "",
  access: "",
  sort: "updated",
};
export function filterDecks(items: DeckItem[], filters: typeof initialFilters) {
  const term = filters.query.toLowerCase().trim();
  return items
    .filter((deck) => {
      const p = deck.payload;
      return (
        (!filters.folder || filters.folder === p.folder) &&
        (!filters.format || filters.format === p.format) &&
        (!filters.access || filters.access === visibility(deck)) &&
        (!term ||
          [
            p.title,
            p.description,
            p.folder,
            p.author,
            p.topic,
            p.file_name,
            ...(p.tags ?? []),
          ]
            .join(" ")
            .toLowerCase()
            .includes(term))
      );
    })
    .sort((a, b) =>
      filters.sort === "title"
        ? a.payload.title.localeCompare(b.payload.title)
        : filters.sort === "created"
          ? b.created_at.localeCompare(a.created_at)
          : (b.updated_at || b.created_at).localeCompare(
              a.updated_at || a.created_at,
            ),
    );
}

export function embedMarkup(deck: DeckItem, rendered?: MarpDeck) {
  const { deck_url: url, embed_enabled, format } = deck.payload;
  if (!deck.is_public || !embed_enabled || !url) return;
  const inline = url.startsWith("data:");
  if (format === "marp" && (!inline || !rendered)) return;
  if (inline && format !== "marp" && format !== "html" && format !== "pdf")
    return;
  if (!inline && !/^https?:\/\//i.test(url)) return;
  const escape = (s: string) =>
    s
      .replaceAll("&", "&amp;")
      .replaceAll('"', "&quot;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  const sandbox =
    format === "marp"
      ? ' sandbox=""'
      : inline
        ? ' sandbox="allow-scripts"'
        : ' sandbox="allow-scripts allow-same-origin allow-forms allow-popups"';
  return (
    '<iframe title="' +
    escape(deck.payload.title) +
    '" src="' +
    escape(
      format === "marp" && rendered
        ? "data:text/html;charset=utf-8," +
            encodeURIComponent(marpDocument(rendered))
        : url,
    ) +
    '" width="100%" height="500"' +
    (inline && format === "pdf" ? "" : sandbox) +
    " allowfullscreen></iframe>"
  );
}
