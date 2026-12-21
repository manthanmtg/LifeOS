"use client";

import { useState } from "react";
import Image from "next/image";
import { Clapperboard, Film, Sparkles, Tv } from "lucide-react";
import { cn } from "@/lib/utils";
import type { BingeItemPayload } from "../types";
import { getTitleMonogram } from "./helpers";

interface PosterArtProps {
  title: string;
  type: BingeItemPayload["type"];
  posterUrl?: string;
  className?: string;
  iconClassName?: string;
  sizes?: string;
}

const TYPE_ICON_MAP = {
  movie: Film,
  series: Tv,
  documentary: Clapperboard,
  anime: Sparkles,
} as const;

const TYPE_PLACEHOLDER_BG = {
  movie: "from-accent/20 via-zinc-900 to-zinc-950 text-accent/70",
  series: "from-success/20 via-zinc-900 to-zinc-950 text-success/70",
  documentary: "from-warning/20 via-zinc-900 to-zinc-950 text-warning/70",
  anime: "from-danger/20 via-zinc-900 to-zinc-950 text-danger/70",
} as const;

export default function PosterArt({
  title,
  type,
  posterUrl,
  className,
  iconClassName,
  sizes = "96px",
}: PosterArtProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = Boolean(posterUrl && failedUrl !== posterUrl);
  const TypeIcon = TYPE_ICON_MAP[type] ?? Tv;

  if (showImage && posterUrl) {
    return (
      <div
        className={cn(
          "relative overflow-hidden bg-zinc-900 border border-zinc-800/80 shrink-0",
          className,
        )}
      >
        <span
          aria-hidden="true"
          className="absolute inset-0 grid place-items-center p-2 text-center text-sm font-semibold text-zinc-400"
        >
          <span className="line-clamp-3 break-words">{title}</span>
        </span>
        <Image
          src={posterUrl}
          alt={title}
          fill
          unoptimized
          sizes={sizes}
          onError={() => setFailedUrl(posterUrl)}
          className="object-cover transition-transform duration-500 ease-out group-hover:scale-105"
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "relative @container/art overflow-hidden border border-zinc-800 bg-gradient-to-br shrink-0 flex flex-col items-center justify-center gap-1 select-none",
        TYPE_PLACEHOLDER_BG[type] ?? TYPE_PLACEHOLDER_BG.series,
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-20 bg-[radial-gradient(circle_at_top_right,var(--accent),transparent_65%)] @[100px]/art:inset-[7%] @[100px]/art:border @[100px]/art:border-current"
      />
      <TypeIcon
        aria-hidden="true"
        className={cn(
          "relative z-10 w-5 h-5 opacity-80 @[100px]/art:absolute @[100px]/art:bottom-[14%] @[100px]/art:size-5",
          iconClassName,
        )}
      />
      <span className="relative z-10 text-xs font-bold tracking-widest uppercase text-zinc-400 @[100px]/art:font-serif @[100px]/art:text-[34cqw] @[100px]/art:font-normal @[100px]/art:tracking-tighter @[100px]/art:text-zinc-200">
        {getTitleMonogram(title)}
      </span>
    </div>
  );
}
