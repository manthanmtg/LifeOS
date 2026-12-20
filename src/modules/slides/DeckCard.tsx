"use client";
import {
  Globe,
  Lock,
  Link2,
  Play,
  Pencil,
  Ellipsis,
  Folder,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { button, modified, panel, visibility } from "./library";
import { FORMAT_LABELS, VISIBILITY_LABELS, type DeckItem } from "./types";
import DeckCover from "./DeckCover";

export type DeckActions = {
  edit: (item: DeckItem) => void;
  manage: (item: DeckItem) => void;
};
interface Props {
  deck: DeckItem;
  present: () => void;
  list?: boolean;
  actions?: DeckActions;
}
export default function DeckCard({
  deck,
  present,
  actions,
  list = false,
}: Props) {
  const p = deck.payload;
  const access = visibility(deck);
  const Access =
    access === "public" ? Globe : access === "link_only" ? Link2 : Lock;
  const detail = [p.folder, p.author, p.topic].filter(Boolean).join(" · ");
  return (
    <article
      className={cn(
        "group min-w-0 bg-(--surface)",
        list
          ? "grid items-center gap-x-3 px-3 py-2.5 @2xl:grid-cols-[1fr_auto]"
          : cn(panel, "flex flex-col overflow-hidden"),
      )}
    >
      <button
        onClick={present}
        aria-label={"Open deck " + p.title}
        title={p.title}
        className={cn(
          "relative min-w-0 overflow-hidden text-left focus-visible:-outline-offset-4",
          list ? "flex items-center gap-3 rounded-lg" : "block w-full",
        )}
      >
        <div className={cn(list && "w-24 shrink-0 overflow-hidden rounded-lg")}>
          <DeckCover deck={deck} compact={list} />
        </div>
        {list ? (
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold">{p.title}</h3>
            <p className="mt-1 truncate text-xs text-zinc-400">
              {[FORMAT_LABELS[p.format], detail, modified(deck)]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
        ) : (
          <span className="absolute inset-0 grid place-items-center bg-(--ink-panel)/10 opacity-0 transition-opacity hover:opacity-100 group-focus-within:opacity-100">
            <span className="grid size-12 place-items-center rounded-full bg-(--ink-text) text-(--ink-panel) shadow-md">
              <Play className="ml-0.5 size-5 fill-current" />
            </span>
          </span>
        )}
      </button>
      {!list && (
        <div className="flex-1 space-y-1 px-4 pt-3">
          <div className="flex min-w-0 items-center justify-between gap-2 text-xs text-zinc-400">
            <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium text-zinc-200">
              {p.folder && <Folder className="size-4 shrink-0 text-zinc-400" />}
              <span className="truncate">
                {p.folder || p.author || "Presentation"}
              </span>
            </span>
            <span className="shrink-0">{modified(deck)}</span>
          </div>
          {p.description && (
            <p className="line-clamp-2 text-sm text-zinc-400 [overflow-wrap:anywhere]">
              {p.description}
            </p>
          )}
        </div>
      )}
      <div
        className={cn(
          "flex items-center justify-between gap-1",
          !list && "mx-3 mt-2 border-t border-zinc-800 py-1",
        )}
      >
        <span
          className={cn(
            "inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-zinc-300",
            list && "mr-2",
          )}
        >
          <Access
            className={cn("size-3.5", deck.is_public && "text-success")}
          />
          {VISIBILITY_LABELS[access]}
        </span>
        <div className="flex items-center">
          <button
            className={cn(button, "gap-1.5 px-2 font-semibold")}
            aria-label={"Present " + p.title}
            onClick={present}
          >
            <Play className="size-3.5 fill-current" />
            Present
          </button>
          {actions && (
            <>
              <button
                className={cn(button, "px-0 text-zinc-400")}
                onClick={() => actions.edit(deck)}
                title="Edit deck"
                aria-label={"Edit " + p.title}
              >
                <Pencil className="size-4" />
              </button>
              <button
                className={cn(button, "px-0 text-zinc-400")}
                title="Details and sharing"
                aria-label={"Manage " + p.title}
                onClick={() => actions.manage(deck)}
              >
                <Ellipsis className="size-5" />
              </button>
            </>
          )}
        </div>
      </div>
    </article>
  );
}
