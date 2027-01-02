"use client";
import {
  Star,
  Globe,
  Lock,
  Copy,
  Ellipsis,
  Pencil,
  Trash2,
  Palette,
  Check,
} from "lucide-react";
import ActionMenu from "@/components/ui/ActionMenu";
import { cn } from "@/lib/utils";
import type { Board } from "./library";
import { button, panel } from "./ui";
import WhiteboardPreview from "./WhiteboardPreview";
import {
  COLOR_LABELS,
  formatDateTime,
  relativeTime,
  type ColorLabel,
} from "./utils";

export type Actions = {
  favorite: (board: Board) => void;
  edit: (board: Board) => void;
  duplicate: (board: Board) => void;
  visibility: (board: Board) => void;
  remove: (board: Board) => void;
  color: (board: Board, color: ColorLabel) => void;
  busy: boolean;
};
export function Favorite({
  board,
  toggle,
  disabled,
}: {
  board: Board;
  toggle: () => void;
  disabled: boolean;
}) {
  const star = board.payload.is_favorite;
  return (
    <button
      className={cn(button, "px-2", star && "text-warning")}
      disabled={disabled}
      title={star ? "Unfavorite board" : "Favorite board"}
      aria-label={star ? "Unfavorite board" : "Favorite board"}
      aria-pressed={star}
      onClick={toggle}
    >
      <Star className="size-4" fill={star ? "currentColor" : "none"} />
    </button>
  );
}
export default function WhiteboardCard({
  board,
  actions,
  now,
  compact = false,
  openBoard,
}: {
  board: Board;
  actions?: Actions;
  now: number;
  compact?: boolean;
  openBoard: (b: Board) => void;
}) {
  const p = board.payload;
  const color = COLOR_LABELS.find((c) => c.value === p.color_label);
  const Visibility = board.is_public ? Globe : Lock;
  const item = cn(button, "justify-start w-full");
  return (
    <article
      className={cn(
        "group relative min-w-0 text-zinc-50 hover:bg-zinc-900/60",
        compact
          ? "flex flex-wrap items-center gap-x-2 px-3 py-2"
          : cn(panel, "flex flex-col hover:border-accent/50"),
      )}
    >
      <button
        aria-label={"Open " + p.name}
        onClick={() => openBoard(board)}
        className={cn(
          "min-w-0 rounded-2xl text-left focus-visible:outline-accent",
          compact
            ? "flex min-h-11 flex-1 basis-52 items-center gap-3"
            : "flex flex-1 flex-col [&>span]:w-full",
        )}
      >
        {!compact && (
          <span
            className={cn(
              "flex h-44 items-center justify-center overflow-hidden rounded-t-2xl border-b border-zinc-800 bg-zinc-900/45",
              board.preview.length === 0 &&
                "bg-[radial-gradient(var(--color-zinc-700)_0.8px,transparent_0.8px)] bg-size-[16px_16px]",
            )}
          >
            <WhiteboardPreview
              elements={board.preview}
              background={board.background}
            />
          </span>
        )}
        <span
          className={cn("block min-w-0 space-y-1", !compact && "px-4 pt-4")}
        >
          <span className="flex items-center gap-2">
            {color && color.value !== "none" && (
              <span
                title={color.label}
                className={cn("size-2.5 shrink-0 rounded-full", color.dot)}
              />
            )}
            <span
              className="truncate font-semibold tracking-tight"
              title={p.name}
            >
              {p.name}
            </span>
          </span>
          {p.description && (
            <span className="block truncate text-sm text-zinc-400">
              {p.description}
            </span>
          )}
          {!!p.tags.length && (
            <span className="block truncate text-xs text-zinc-400">
              {p.tags.map((t) => "#" + t).join("  ")}
            </span>
          )}
        </span>
      </button>
      <div
        className={cn(
          "flex items-center gap-1 text-xs text-zinc-400",
          compact ? "ml-auto" : "px-3 py-1.5",
        )}
      >
        <Visibility
          aria-label={board.is_public ? "Public" : "Private"}
          className={cn("size-3.5", board.is_public && "text-success")}
        />
        <time
          suppressHydrationWarning
          className="mx-1 mr-auto truncate"
          title={formatDateTime(board.updated_at)}
          dateTime={board.updated_at}
        >
          {relativeTime(board.updated_at, now)}
          {board.count > 0 && (
            <span className="ml-1">
              · {board.count} {board.count === 1 ? "item" : "items"}
            </span>
          )}
        </time>
        {actions && (
          <div aria-label="Board actions" className="flex items-center">
            <Favorite
              board={board}
              disabled={actions.busy}
              toggle={() => actions.favorite(board)}
            />
            <ActionMenu label="Color label" icon={Palette}>
              <div role="radiogroup" aria-label="Board color">
                {COLOR_LABELS.map((c) => (
                  <button
                    key={c.value}
                    role="radio"
                    aria-checked={p.color_label === c.value}
                    disabled={actions.busy}
                    className={item}
                    onClick={() => actions.color(board, c.value)}
                  >
                    <span className={cn("size-3 rounded-full", c.dot)} />
                    {c.label}
                    {c.value === p.color_label && (
                      <Check className="ml-auto size-4" />
                    )}
                  </button>
                ))}
              </div>
            </ActionMenu>
            <ActionMenu label={"More actions for " + p.name} icon={Ellipsis}>
              <button
                className={item}
                disabled={actions.busy}
                onClick={() => actions.edit(board)}
              >
                <Pencil className="size-4" />
                Edit details
              </button>
              <button
                className={item}
                disabled={actions.busy}
                onClick={() => actions.duplicate(board)}
              >
                <Copy className="size-4" />
                Duplicate
              </button>
              <button
                className={item}
                disabled={actions.busy}
                onClick={() => actions.visibility(board)}
              >
                <Visibility className="size-4" />
                {board.is_public ? "Make private" : "Make public"}
              </button>
              <button
                className={cn(item, "text-danger")}
                disabled={actions.busy}
                onClick={() => actions.remove(board)}
              >
                <Trash2 className="size-4" />
                Delete
              </button>
            </ActionMenu>
          </div>
        )}
      </div>
    </article>
  );
}
