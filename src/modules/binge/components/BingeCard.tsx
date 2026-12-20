"use client";

import { memo, useState, useId } from "react";
import {
  Bookmark,
  CircleCheck,
  CircleMinus,
  CirclePlay,
  Check,
  Ellipsis,
  Pencil,
  Play,
  Plus,
  Star,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  STATUS_LABELS,
  TYPE_LABELS,
  type BingeItem,
  type BingeViewMode,
} from "../types";
import BingeSheet from "./BingeSheet";
import PosterArt from "./PosterArt";

interface BingeCardProps {
  item: BingeItem;
  viewMode: BingeViewMode;
  onSelect: (item: BingeItem) => void;
  onEdit: (item: BingeItem) => void;
  onDelete: (id: string) => void;
  onQuickIncrementEpisode: (item: BingeItem) => void;
  onQuickStatusChange: (
    item: BingeItem,
    status: BingeItem["payload"]["status"],
  ) => void;
  busy: boolean;
}

const statusIcons = {
  to_watch: Bookmark,
  watching: CirclePlay,
  completed: CircleCheck,
  dropped: CircleMinus,
};

function BingeCard({
  item,
  viewMode,
  onSelect,
  onEdit,
  onDelete,
  onQuickIncrementEpisode,
  onQuickStatusChange,
  busy,
}: BingeCardProps) {
  const statusId = useId();
  const [actions, setActions] = useState(false);
  const {
    title,
    poster_url,
    type,
    year,
    status,
    rating,
    current_season,
    current_episode,
    platform,
  } = item.payload;
  const StatusIcon = statusIcons[status] ?? Bookmark;
  const grid = viewMode === "grid";
  const episodic = type === "series" || type === "anime";
  const progress =
    episodic && current_episode
      ? `S${current_season || 1}E${current_episode}`
      : "";
  const quick =
    status === "to_watch"
      ? {
          icon: Play,
          label: "Start watching",
          menuLabel: "Start watching",
          run: () => onQuickStatusChange(item, "watching"),
        }
      : status !== "watching"
        ? null
        : episodic
          ? {
              icon: Plus,
              label: "Next episode for",
              menuLabel: "Next episode",
              run: () => onQuickIncrementEpisode(item),
            }
          : {
              icon: Check,
              label: "Mark completed for",
              menuLabel: "Mark completed",
              run: () => onQuickStatusChange(item, "completed"),
            };
  const actionClass =
    "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm hover:bg-zinc-800";
  return (
    <article
      className={cn(
        "group relative min-w-0 @container/card",
        !grid && "flex items-center gap-1 py-2",
      )}
    >
      <button
        type="button"
        onClick={() => onSelect(item)}
        aria-label={`View details for ${title}`}
        aria-describedby={statusId}
        className={cn(
          "min-w-0 rounded-lg text-left",
          grid ? "block w-full" : "flex flex-1 items-center gap-3",
        )}
      >
        <PosterArt
          title={title}
          type={type}
          posterUrl={poster_url}
          className={cn(
            "aspect-[2/3] shadow-sm",
            grid ? "w-full rounded-xl" : "w-10 rounded-md",
          )}
          iconClassName={grid ? "size-9" : "size-4"}
          sizes={grid ? "(max-width: 540px) 46vw, 200px" : "40px"}
        />
        <div
          className={cn(
            "min-w-0 flex-1",
            grid ? "pt-2 pr-8" : "flex items-center gap-3",
          )}
        >
          <div className="min-w-0 flex-1">
            <h3 className="line-clamp-2 text-sm font-semibold leading-5 text-zinc-50 [overflow-wrap:anywhere] group-hover:text-accent">
              {title}
            </h3>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs leading-5 text-zinc-400">
              <span title={STATUS_LABELS[status]}>
                <span id={statusId} className="sr-only">
                  {STATUS_LABELS[status]}
                </span>
                <StatusIcon
                  className={cn(
                    "size-3.5",
                    status === "watching" && "text-warning",
                    status === "completed" && "text-success",
                  )}
                />
              </span>
              {[year, TYPE_LABELS[type], progress].filter(Boolean).join(" · ")}
              {rating ? (
                <span className="inline-flex items-center gap-0.5 font-medium text-zinc-200">
                  <Star className="size-3 text-warning" fill="currentColor" />
                  {rating}
                </span>
              ) : null}
            </div>
          </div>
          {!grid && (
            <>
              <span className="hidden w-32 truncate text-sm text-zinc-400 @2xl:block">
                {platform}
              </span>
              <span className="hidden w-24 text-sm text-zinc-300 @lg:block">
                {STATUS_LABELS[status]}
              </span>
            </>
          )}
        </div>
      </button>
      {quick && (
        <button
          type="button"
          title={quick.label + " " + title}
          aria-label={quick.label + " " + title}
          onClick={quick.run}
          disabled={busy}
          className={cn(
            "grid size-11 shrink-0 place-items-center rounded-lg text-zinc-200 transition-opacity disabled:opacity-50",
            grid
              ? "absolute right-0 top-0 [@media(hover:hover)]:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
              : "hover:bg-zinc-800",
          )}
        >
          <span
            className={cn(
              "grid size-8 place-items-center rounded-full",
              grid && "bg-zinc-950/90 shadow-sm hover:bg-zinc-950",
            )}
          >
            <quick.icon className="size-4" />
          </span>
        </button>
      )}
      <button
        type="button"
        aria-label={`Actions for ${title}`}
        aria-haspopup="dialog"
        onClick={() => setActions(true)}
        disabled={busy}
        className={cn(
          "grid size-11 shrink-0 place-items-center rounded-lg text-zinc-400 hover:text-zinc-50 hover:bg-zinc-800/60",
          grid && "absolute -right-2 top-[calc(100cqw*1.5)]",
        )}
      >
        <Ellipsis className="size-5" />
      </button>
      {actions && (
        <BingeSheet title={title} onClose={() => setActions(false)}>
          {quick && (
            <button
              type="button"
              className={actionClass}
              onClick={() => {
                setActions(false);
                quick.run();
              }}
            >
              <quick.icon className="size-4" />
              {quick.menuLabel}
            </button>
          )}
          <button
            type="button"
            className={actionClass}
            onClick={() => {
              setActions(false);
              onEdit(item);
            }}
          >
            <Pencil className="size-4" />
            Edit
          </button>
          <button
            type="button"
            className={cn(actionClass, "text-danger")}
            onClick={() => {
              setActions(false);
              onDelete(item._id);
            }}
          >
            <Trash2 className="size-4" />
            Delete
          </button>
        </BingeSheet>
      )}
    </article>
  );
}

export default memo(BingeCard);
