"use client";

import { Check, Plus } from "lucide-react";
import type { BingeItem } from "../types";
import PosterArt from "./PosterArt";

interface BingeSpotlightProps {
  watchingItems: BingeItem[];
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
  updatingId,
  onSelect,
  onQuickIncrementEpisode,
  onQuickStatusChange,
}: BingeSpotlightProps) {
  if (!watchingItems.length) return null;
  return (
    <section aria-label="Continue Watching" className="space-y-2">
      <h2 className="text-sm font-semibold">Continue Watching</h2>
      <div className="flex snap-x gap-3 overflow-x-auto pb-1">
        {watchingItems.map((item) => {
          const {
            type,
            title,
            poster_url,
            current_season,
            current_episode,
            platform,
            year,
          } = item.payload;
          const episodic = type === "series" || type === "anime";
          return (
            <div
              key={item._id}
              className="flex w-72 max-w-full shrink-0 snap-start items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 p-2"
            >
              <button
                type="button"
                className="flex min-w-0 flex-1 items-center gap-3 text-left"
                onClick={() => onSelect(item)}
              >
                <PosterArt
                  title={title}
                  type={type}
                  posterUrl={poster_url}
                  className="w-9 aspect-[2/3] rounded-md"
                  sizes="36px"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{title}</p>
                  <p className="truncate text-xs text-zinc-400">
                    {episodic
                      ? `S${current_season || 1} · ${current_episode ? "Ep " + current_episode : "Starting"}`
                      : platform || year || "In progress"}
                  </p>
                </div>
              </button>
              <button
                type="button"
                disabled={updatingId !== null}
                onClick={() =>
                  episodic
                    ? onQuickIncrementEpisode(item)
                    : onQuickStatusChange(item, "completed")
                }
                aria-label={
                  episodic
                    ? `Next episode for ${title}`
                    : `Mark ${title} completed`
                }
                className="inline-flex h-11 shrink-0 items-center gap-1 rounded-lg bg-accent/10 px-3 text-xs font-semibold text-zinc-100 hover:bg-accent/20 disabled:opacity-50"
              >
                {episodic ? (
                  <>
                    <Plus className="size-4" />1 Ep
                  </>
                ) : (
                  <>
                    <Check className="size-4" />
                    Done
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
