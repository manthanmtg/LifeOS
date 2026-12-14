"use client";

import { Play, Plus, RefreshCw, Sparkles, Check, Tv } from "lucide-react";
import { cn } from "@/lib/utils";
import type { BingeItem } from "../types";
import { TYPE_LABELS } from "../types";
import PosterArt from "./PosterArt";

interface BingeSpotlightProps {
  watchingItems: BingeItem[];
  nextUpItems: BingeItem[];
  updatingId: string | null;
  onSelect: (item: BingeItem) => void;
  onQuickIncrementEpisode: (item: BingeItem) => void;
  onQuickStatusChange: (
    item: BingeItem,
    nextStatus: BingeItem["payload"]["status"],
  ) => void;
}

export default function BingeSpotlight({
  watchingItems,
  nextUpItems,
  updatingId,
  onSelect,
  onQuickIncrementEpisode,
  onQuickStatusChange,
}: BingeSpotlightProps) {
  if (watchingItems.length === 0 && nextUpItems.length === 0) {
    return null;
  }

  return (
    <section aria-label="Spotlight" className="space-y-4">
      {/* Continue Watching horizontal snap rail */}
      {watchingItems.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-0.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-warning/15 text-warning">
                <Play className="w-3.5 h-3.5" fill="currentColor" />
              </span>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                Continue Watching
              </h2>
            </div>
            <span className="text-xs text-zinc-500 tabular-nums">
              {watchingItems.length} active
            </span>
          </div>

          <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-1 no-scrollbar">
            {watchingItems.map((item) => {
              const isSeries =
                item.payload.type === "series" || item.payload.type === "anime";
              const isBusy = updatingId === item._id;
              const season = item.payload.current_season || 1;
              const episode = item.payload.current_episode || 0;

              return (
                <div
                  key={item._id}
                  className="snap-start shrink-0 w-[290px] sm:w-[320px] md:w-[330px] rounded-2xl border border-zinc-800 bg-zinc-900/75 p-3.5 flex items-center gap-3.5 relative overflow-hidden group hover:border-warning/35 transition-colors"
                >
                  <div
                    aria-hidden="true"
                    className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-warning/80 via-warning/30 to-transparent"
                  />
                  <button
                    type="button"
                    onClick={() => onSelect(item)}
                    className="flex items-center gap-3.5 flex-1 min-w-0 text-left focus-visible:outline-none"
                  >
                    <PosterArt
                      title={item.payload.title}
                      type={item.payload.type}
                      posterUrl={item.payload.poster_url}
                      className="w-14 h-20 rounded-xl"
                      sizes="56px"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-sm font-semibold text-zinc-50 line-clamp-1">
                        {item.payload.title}
                      </p>
                      <p className="text-xs text-zinc-400 truncate">
                        {TYPE_LABELS[item.payload.type]}
                        {item.payload.platform
                          ? ` · ${item.payload.platform}`
                          : ""}
                      </p>
                      {isSeries ? (
                        <p className="text-xs font-medium text-warning tabular-nums">
                          S{season}
                          {episode > 0 ? ` · Ep ${episode}` : " · Starting"}
                          {item.payload.total_seasons
                            ? ` / ${item.payload.total_seasons}S`
                            : ""}
                        </p>
                      ) : (
                        <p className="text-xs text-zinc-500">
                          {item.payload.year || "In progress"}
                        </p>
                      )}
                    </div>
                  </button>

                  <div className="flex flex-col gap-1.5 shrink-0">
                    {isSeries ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onQuickIncrementEpisode(item)}
                        aria-label={`Next episode for ${item.payload.title}`}
                        title="Log next episode (+1 Ep)"
                        className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border border-warning/30 bg-warning/15 hover:bg-warning/25 px-3 text-xs font-semibold text-warning transition-colors disabled:opacity-50 touch-manipulation"
                      >
                        {isBusy ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <>
                            <Plus className="w-3.5 h-3.5" />
                            <span>1 Ep</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onQuickStatusChange(item, "completed")}
                        aria-label={`Mark ${item.payload.title} completed`}
                        title="Mark completed"
                        className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border border-success/30 bg-success/15 hover:bg-success/25 px-3 text-xs font-semibold text-success transition-colors disabled:opacity-50 touch-manipulation"
                      >
                        {isBusy ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Done</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Next Up Queue horizontal rail */}
      {nextUpItems.length > 0 && (
        <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-3.5 sm:p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-accent" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Next up in queue
              </h2>
            </div>
            <span className="text-xs text-zinc-500">Tap to open or start</span>
          </div>

          <div className="flex gap-2.5 overflow-x-auto snap-x snap-mandatory pb-0.5 no-scrollbar sm:flex-wrap">
            {nextUpItems.map((item) => {
              const isBusy = updatingId === item._id;
              return (
                <div
                  key={item._id}
                  className={cn(
                    "snap-start shrink-0 sm:shrink flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/60 pl-2 pr-1.5 py-1.5 transition-colors hover:border-zinc-700",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onSelect(item)}
                    title="Open this item to inspect or edit"
                    className="flex items-center gap-2.5 min-h-10 px-1.5 text-left rounded-lg hover:bg-zinc-900/70 transition-colors touch-manipulation"
                  >
                    <Tv className="w-3.5 h-3.5 text-accent shrink-0" />
                    <span className="text-sm font-medium text-zinc-100 truncate max-w-44">
                      {item.payload.title}
                    </span>
                    {item.payload.recommended_by && (
                      <span className="text-xs text-zinc-500 truncate max-w-28 hidden sm:inline">
                        · {item.payload.recommended_by}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onQuickStatusChange(item, "watching")}
                    aria-label={`Start watching ${item.payload.title}`}
                    title="Move to Watching"
                    className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-accent/25 bg-accent/10 hover:bg-accent/20 px-2.5 text-xs font-medium text-accent transition-colors disabled:opacity-50 touch-manipulation"
                  >
                    {isBusy ? (
                      <RefreshCw className="w-3 h-3 animate-spin" />
                    ) : (
                      <>
                        <Play className="w-3 h-3" fill="currentColor" />
                        <span>Start</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
