"use client";

import { motion } from "framer-motion";
import {
  Star,
  Edit3,
  Trash2,
  RefreshCw,
  Plus,
  RotateCcw,
  UserCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { BingeItem, BingeViewMode } from "../types";
import { formatRelativeDate } from "./helpers";
import {
  STATUS_LABELS,
  STATUS_STYLES,
  STATUS_ACCENT_BARS,
  TYPE_LABELS,
  TYPE_STYLES,
} from "../types";
import PosterArt from "./PosterArt";

const cardVariants = {
  hidden: { opacity: 0, y: 14, scale: 0.98 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      delay: Math.min(i * 0.03, 0.24),
      duration: 0.3,
      ease: "easeOut" as const,
    },
  }),
  exit: { opacity: 0, scale: 0.96, transition: { duration: 0.18 } },
};

interface BingeCardProps {
  item: BingeItem;
  onEdit: (item: BingeItem) => void;
  onDelete: (id: string) => void;
  onSelect?: (item: BingeItem) => void;
  onQuickIncrementEpisode?: (item: BingeItem) => void;
  isDeletingId: string | null;
  updatingId?: string | null;
  viewMode?: BingeViewMode;
  index: number;
  currentTimeMs: number | null;
}

function SeasonProgress({
  item,
  canQuickBump,
  isUpdating,
  onQuickIncrementEpisode,
}: {
  item: BingeItem;
  canQuickBump: boolean;
  isUpdating: boolean;
  onQuickIncrementEpisode?: (item: BingeItem) => void;
}) {
  const { current_season, current_episode, total_seasons } = item.payload;
  if (!current_season && !canQuickBump) return null;

  const progress =
    current_season && total_seasons && total_seasons > 0
      ? Math.min((current_season / total_seasons) * 100, 100)
      : 0;

  return (
    <div className="space-y-1.5 pt-0.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-zinc-400 tabular-nums">
          {current_season ? `S${current_season}` : "S1"}
          {current_episode ? ` · Ep ${current_episode}` : ""}
          {total_seasons ? ` / ${total_seasons} seasons` : ""}
        </p>
        {canQuickBump && onQuickIncrementEpisode && (
          <button
            type="button"
            disabled={isUpdating}
            onClick={() => onQuickIncrementEpisode(item)}
            aria-label={`Next episode for ${item.payload.title}`}
            title="Log next episode (+1 Ep)"
            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-warning/30 bg-warning/10 hover:bg-warning/20 px-2.5 text-xs font-semibold text-warning transition-colors disabled:opacity-50 touch-manipulation"
          >
            {isUpdating ? (
              <RefreshCw className="w-3 h-3 animate-spin" />
            ) : (
              <Plus className="w-3 h-3" />
            )}
            <span>1 Ep</span>
          </button>
        )}
      </div>
      {progress > 0 && (
        <div
          className="h-1.5 rounded-full bg-zinc-800/80 overflow-hidden"
          role="progressbar"
          aria-valuenow={current_season}
          aria-valuemin={0}
          aria-valuemax={total_seasons}
          aria-label="Season progress"
        >
          <motion.div
            className="h-full rounded-full bg-accent"
            initial={{ width: 0 }}
            animate={{ width: `${progress}%` }}
            transition={{ delay: 0.2, duration: 0.5, ease: "easeOut" }}
          />
        </div>
      )}
    </div>
  );
}

export default function BingeCard({
  item,
  onEdit,
  onDelete,
  onSelect,
  onQuickIncrementEpisode,
  isDeletingId,
  updatingId = null,
  viewMode = "grid",
  index,
  currentTimeMs,
}: BingeCardProps) {
  const isDeleting = isDeletingId === item._id;
  const isUpdating = updatingId === item._id;
  const isSeries =
    item.payload.type === "series" || item.payload.type === "anime";
  const canQuickBump = isSeries && item.payload.status === "watching";

  const handleOpenDetail = () => {
    if (onSelect) {
      onSelect(item);
    } else {
      onEdit(item);
    }
  };

  if (viewMode === "list") {
    return (
      <motion.article
        layout
        custom={index}
        variants={cardVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
        className="bg-zinc-900 border border-zinc-800 rounded-2xl p-3 sm:p-4 flex items-center gap-3 sm:gap-4 hover:border-zinc-700 transition-colors group relative overflow-hidden"
      >
        <div
          aria-hidden="true"
          className={cn(
            "absolute top-0 left-0 bottom-0 w-[3px]",
            item.payload.status === "watching" && "bg-warning/70",
            item.payload.status === "completed" && "bg-success/70",
            item.payload.status === "to_watch" && "bg-accent/70",
            item.payload.status === "dropped" && "bg-zinc-600/70",
          )}
        />

        <button
          type="button"
          onClick={handleOpenDetail}
          className="flex items-center gap-3 sm:gap-4 flex-1 min-w-0 text-left focus-visible:outline-none"
        >
          <PosterArt
            title={item.payload.title}
            type={item.payload.type}
            posterUrl={item.payload.poster_url}
            className="w-12 aspect-[2/3] rounded-lg"
            sizes="48px"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-sm sm:text-base font-semibold text-zinc-50 truncate">
                {item.payload.title}
              </p>
              {item.payload.year && (
                <span className="text-xs text-zinc-500 tabular-nums">
                  ({item.payload.year})
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className={cn(
                  "text-xs px-2 py-0.5 rounded-full border font-medium",
                  TYPE_STYLES[item.payload.type],
                )}
              >
                {TYPE_LABELS[item.payload.type]}
              </span>
              <span
                className={cn(
                  "text-xs px-2 py-0.5 rounded-full border font-medium",
                  STATUS_STYLES[item.payload.status],
                )}
              >
                {STATUS_LABELS[item.payload.status]}
              </span>
              {item.payload.platform && (
                <span className="text-xs text-zinc-400 truncate">
                  · {item.payload.platform}
                </span>
              )}
              {isSeries && item.payload.current_season && (
                <span className="text-xs text-zinc-400 tabular-nums">
                  · S{item.payload.current_season}
                  {item.payload.current_episode
                    ? `E${item.payload.current_episode}`
                    : ""}
                </span>
              )}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {item.payload.rating ? (
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-warning/25 bg-warning/10 px-2.5 py-1 text-xs font-semibold text-warning tabular-nums">
              <Star className="w-3 h-3" fill="currentColor" />
              {item.payload.rating}
            </span>
          ) : null}
          {canQuickBump && onQuickIncrementEpisode && (
            <button
              type="button"
              disabled={isUpdating || isDeleting}
              onClick={() => onQuickIncrementEpisode(item)}
              aria-label={`Next episode for ${item.payload.title}`}
              title="Log next episode (+1 Ep)"
              className="hidden sm:inline-flex min-h-11 items-center gap-1 rounded-xl border border-warning/30 bg-warning/10 hover:bg-warning/20 px-3 text-xs font-semibold text-warning transition-colors disabled:opacity-50 touch-manipulation"
            >
              {isUpdating ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              <span>1 Ep</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onEdit(item)}
            disabled={isDeleting}
            aria-label="Edit item"
            title="Edit"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 disabled:opacity-50 transition-colors touch-manipulation"
          >
            <Edit3 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(item._id)}
            disabled={isDeleting}
            aria-label="Delete item"
            title="Delete"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-zinc-400 hover:text-danger hover:bg-danger/10 disabled:opacity-50 transition-colors touch-manipulation"
          >
            {isDeleting ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Trash2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </motion.article>
    );
  }

  return (
    <motion.article
      layout
      custom={index}
      variants={cardVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex flex-col gap-3.5 hover:border-zinc-700 hover:shadow-xl hover:shadow-zinc-950/40 transition-all group relative overflow-hidden"
    >
      {/* Top status hairline */}
      <div
        aria-hidden="true"
        className={cn(
          "absolute top-0 left-0 right-0 h-[2px]",
          STATUS_ACCENT_BARS[item.payload.status] ??
            STATUS_ACCENT_BARS.to_watch,
        )}
      />

      {/* Ambient hover glow */}
      <div
        aria-hidden="true"
        className={cn(
          "absolute -top-12 -right-12 w-28 h-28 rounded-full blur-3xl opacity-0 transition-opacity duration-300 group-hover:opacity-15 pointer-events-none",
          item.payload.status === "watching" && "bg-warning",
          item.payload.status === "completed" && "bg-success",
          item.payload.status === "to_watch" && "bg-accent",
          item.payload.status === "dropped" && "bg-zinc-500",
        )}
      />

      <div className="flex items-start gap-3.5 relative z-10">
        {/* 2:3 Cinematic Poster with floating rating pill */}
        <button
          type="button"
          onClick={handleOpenDetail}
          aria-label={`View details for ${item.payload.title}`}
          className="relative shrink-0 rounded-xl focus-visible:outline-none group/poster touch-manipulation"
        >
          <PosterArt
            title={item.payload.title}
            type={item.payload.type}
            posterUrl={item.payload.poster_url}
            className="w-20 sm:w-[88px] aspect-[2/3] rounded-xl shadow-md"
            sizes="(max-width: 640px) 80px, 88px"
          />
          {item.payload.rating ? (
            <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-0.5 rounded-lg border border-warning/35 bg-zinc-950/90 px-1.5 py-0.5 text-xs font-bold text-warning tabular-nums shadow-sm">
              <Star className="w-2.5 h-2.5" fill="currentColor" />
              {item.payload.rating}
            </span>
          ) : null}
        </button>

        {/* Primary metadata */}
        <div className="flex-1 min-w-0 space-y-2">
          <button
            type="button"
            onClick={handleOpenDetail}
            className="block w-full text-left focus-visible:outline-none"
          >
            <h3 className="text-base font-semibold text-zinc-50 line-clamp-2 leading-snug group-hover:text-accent transition-colors">
              {item.payload.title}
            </h3>
          </button>

          <div className="flex items-center gap-1.5 text-xs text-zinc-400 flex-wrap">
            {item.payload.year && (
              <span className="tabular-nums">{item.payload.year}</span>
            )}
            {item.payload.platform && (
              <span className="truncate max-w-36">
                {item.payload.year ? "· " : ""}
                {item.payload.platform}
              </span>
            )}
            {currentTimeMs !== null && (
              <span className="text-zinc-500 ml-auto tabular-nums">
                {formatRelativeDate(item.created_at, currentTimeMs)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className={cn(
                "text-xs px-2.5 py-0.5 rounded-full border font-medium",
                TYPE_STYLES[item.payload.type],
              )}
            >
              {TYPE_LABELS[item.payload.type]}
            </span>
            <span
              className={cn(
                "text-xs px-2.5 py-0.5 rounded-full border font-medium",
                STATUS_STYLES[item.payload.status],
              )}
            >
              {STATUS_LABELS[item.payload.status]}
            </span>
            {item.payload.rewatched && item.payload.rewatch_count > 0 && (
              <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border border-accent/25 bg-accent/10 text-accent tabular-nums">
                <RotateCcw className="w-2.5 h-2.5" />×
                {item.payload.rewatch_count}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Series progress + quick +1 Ep */}
      {isSeries && (
        <div className="relative z-10">
          <SeasonProgress
            item={item}
            canQuickBump={canQuickBump}
            isUpdating={isUpdating}
            onQuickIncrementEpisode={onQuickIncrementEpisode}
          />
        </div>
      )}

      {/* Notes snippet */}
      {item.payload.notes && (
        <p className="text-xs leading-relaxed text-zinc-400 line-clamp-2 relative z-10">
          {item.payload.notes}
        </p>
      )}

      {/* Footer: Genre / Recommender + Touch-ready actions */}
      <div className="flex items-center justify-between gap-2 pt-2 mt-auto border-t border-zinc-800/70 relative z-10">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          {item.payload.genre && (
            <span className="px-2.5 py-1 rounded-lg bg-zinc-800/80 text-zinc-300 text-xs truncate max-w-40">
              {item.payload.genre}
            </span>
          )}
          {item.payload.recommended_by && (
            <span className="inline-flex items-center gap-1 text-xs text-zinc-500 truncate max-w-32">
              <UserCheck className="w-3 h-3 shrink-0" />
              {item.payload.recommended_by}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0 opacity-100 xl:opacity-75 xl:group-hover:opacity-100 xl:focus-within:opacity-100 transition-opacity">
          <button
            type="button"
            onClick={() => onEdit(item)}
            disabled={isDeleting}
            aria-label="Edit item"
            title="Edit"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 disabled:opacity-50 transition-colors touch-manipulation"
          >
            <Edit3 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(item._id)}
            disabled={isDeleting}
            aria-label="Delete item"
            title="Delete"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-zinc-400 hover:text-danger hover:bg-danger/10 disabled:opacity-50 transition-colors touch-manipulation"
          >
            {isDeleting ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Trash2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>
    </motion.article>
  );
}
