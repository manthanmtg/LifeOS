"use client";

import { useEffect } from "react";
import { motion } from "framer-motion";
import {
  X,
  Edit3,
  Trash2,
  Star,
  Plus,
  Minus,
  RefreshCw,
  RotateCcw,
  UserCheck,
  Tv,
  Calendar,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { BingeItem } from "../types";
import {
  STATUSES,
  STATUS_LABELS,
  STATUS_STYLES,
  TYPE_LABELS,
  TYPE_STYLES,
} from "../types";
import { formatRelativeDate, getRatingDescriptor } from "./helpers";
import PosterArt from "./PosterArt";

interface BingeDetailModalProps {
  item: BingeItem;
  currentTimeMs: number | null;
  updatingId: string | null;
  isDeletingId: string | null;
  onClose: () => void;
  onEdit: (item: BingeItem) => void;
  onDelete: (id: string) => void;
  onQuickStatusChange: (
    item: BingeItem,
    nextStatus: BingeItem["payload"]["status"],
  ) => void;
  onAdjustEpisode: (item: BingeItem, delta: number) => void;
}

export default function BingeDetailModal({
  item,
  currentTimeMs,
  updatingId,
  isDeletingId,
  onClose,
  onEdit,
  onDelete,
  onQuickStatusChange,
  onAdjustEpisode,
}: BingeDetailModalProps) {
  const isBusy = updatingId === item._id || isDeletingId === item._id;
  const isSeries =
    item.payload.type === "series" || item.payload.type === "anime";
  const currentSeason = item.payload.current_season || 1;
  const currentEpisode = item.payload.current_episode || 0;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="binge-detail-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/80 backdrop-blur-sm sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 24, scale: 0.98 }}
        transition={{ duration: 0.22, ease: "easeOut" }}
        className="w-full sm:max-w-2xl bg-zinc-900 border border-zinc-800 rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[92dvh] sm:max-h-[88dvh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-zinc-800 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={cn(
                "text-xs px-2.5 py-0.5 rounded-full border font-medium shrink-0",
                TYPE_STYLES[item.payload.type],
              )}
            >
              {TYPE_LABELS[item.payload.type]}
            </span>
            {item.payload.year && (
              <span className="text-xs text-zinc-400 tabular-nums">
                {item.payload.year}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors touch-manipulation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="p-5 space-y-5 overflow-y-auto">
          <div className="flex flex-col sm:flex-row gap-4 sm:gap-5">
            <PosterArt
              title={item.payload.title}
              type={item.payload.type}
              posterUrl={item.payload.poster_url}
              className="w-28 sm:w-36 aspect-[2/3] rounded-2xl mx-auto sm:mx-0 shadow-lg"
              sizes="(max-width: 640px) 112px, 144px"
            />

            <div className="flex-1 min-w-0 space-y-3">
              <div>
                <h2
                  id="binge-detail-title"
                  className="text-xl sm:text-2xl font-bold text-zinc-50 leading-tight"
                >
                  {item.payload.title}
                </h2>
                <div className="flex items-center gap-2 flex-wrap mt-1.5 text-xs text-zinc-400">
                  {item.payload.platform && (
                    <span className="inline-flex items-center gap-1">
                      <Tv className="w-3.5 h-3.5 text-accent" />
                      {item.payload.platform}
                    </span>
                  )}
                  {currentTimeMs !== null && (
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      Added {formatRelativeDate(item.created_at, currentTimeMs)}
                    </span>
                  )}
                </div>
              </div>

              {/* Rating & Badges */}
              <div className="flex items-center gap-2 flex-wrap">
                {item.payload.rating ? (
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-warning/30 bg-warning/10 px-3 py-1.5 text-xs font-semibold text-warning tabular-nums">
                    <Star className="w-3.5 h-3.5" fill="currentColor" />
                    {item.payload.rating}/10 ·{" "}
                    {getRatingDescriptor(item.payload.rating)}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950/60 px-3 py-1.5 text-xs text-zinc-500">
                    Unrated
                  </span>
                )}
                {item.payload.rewatched && item.payload.rewatch_count > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-xl border border-accent/25 bg-accent/10 px-3 py-1.5 text-xs font-medium text-accent tabular-nums">
                    <RotateCcw className="w-3.5 h-3.5" />
                    Rewatched ×{item.payload.rewatch_count}
                  </span>
                )}
              </div>

              {/* Genre & Recommender */}
              <div className="flex items-center gap-2 flex-wrap">
                {item.payload.genre && (
                  <span className="px-2.5 py-1 rounded-lg bg-zinc-800 text-zinc-300 text-xs">
                    {item.payload.genre}
                  </span>
                )}
                {item.payload.recommended_by && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-950/60 border border-zinc-800 text-zinc-400 text-xs">
                    <UserCheck className="w-3.5 h-3.5 text-accent" />
                    Recommended by {item.payload.recommended_by}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Quick Status Switcher */}
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Watch Status
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {STATUSES.map((status) => {
                const active = item.payload.status === status;
                return (
                  <button
                    key={status}
                    type="button"
                    disabled={isBusy || active}
                    onClick={() => onQuickStatusChange(item, status)}
                    aria-pressed={active}
                    className={cn(
                      "min-h-11 rounded-xl border px-3 py-2 text-xs font-medium transition-colors touch-manipulation",
                      active
                        ? STATUS_STYLES[status]
                        : "border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700",
                    )}
                  >
                    {STATUS_LABELS[status]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Episode Stepper for Series/Anime */}
          {isSeries && (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Progress
                </p>
                <p className="text-sm font-semibold text-zinc-100 mt-0.5 tabular-nums">
                  Season {currentSeason} · Episode {currentEpisode}
                  {item.payload.total_seasons
                    ? ` (of ${item.payload.total_seasons} seasons)`
                    : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isBusy || currentEpisode <= 1}
                  onClick={() => onAdjustEpisode(item, -1)}
                  aria-label="Previous episode"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800 disabled:opacity-40 transition-colors touch-manipulation"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onAdjustEpisode(item, 1)}
                  aria-label="Next episode"
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-warning/35 bg-warning/15 hover:bg-warning/25 px-4 text-xs font-semibold text-warning disabled:opacity-50 transition-colors touch-manipulation"
                >
                  {updatingId === item._id ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  <span>Next Episode</span>
                </button>
              </div>
            </div>
          )}

          {/* Notes */}
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Notes &amp; Review
            </p>
            {item.payload.notes ? (
              <p className="text-sm leading-relaxed text-zinc-300 whitespace-pre-wrap rounded-2xl border border-zinc-800/80 bg-zinc-950/50 p-4">
                {item.payload.notes}
              </p>
            ) : (
              <p className="text-sm text-zinc-500 italic">
                No notes added yet.
              </p>
            )}
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-t border-zinc-800 bg-zinc-900/95 shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onDelete(item._id)}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-danger/30 bg-danger/10 hover:bg-danger/20 px-4 text-sm font-medium text-danger disabled:opacity-50 transition-colors touch-manipulation"
          >
            {isDeletingId === item._id ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Trash2 className="w-4 h-4" />
            )}
            <span>Delete</span>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => onEdit(item)}
            className="inline-flex min-h-11 flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl bg-accent hover:bg-accent-hover px-5 text-sm font-semibold text-zinc-50 disabled:opacity-50 transition-colors touch-manipulation"
          >
            <Edit3 className="w-4 h-4" />
            <span>Edit Full Details</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
}
