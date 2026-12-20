"use client";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { FORMAT_LABELS, type DeckItem } from "./types";

const themes = [
  ["var(--series-primary)", "var(--ink-text)"],
  ["var(--series-fourth)", "var(--ink-text)"],
  ["var(--series-third)", "var(--ink-panel)"],
  ["var(--ink-chart)", "var(--ink-text)"],
  ["var(--series-secondary)", "var(--ink-text)"],
  ["var(--series-primary)", "var(--ink-panel)"],
] as const;
const lines = Array.from({ length: 10 }, (_, i) => i);
function Motif({ variant }: { variant: number }) {
  switch (variant) {
    case 3:
      return (
        <>
          {lines.slice(0, 7).map((i) => (
            <g
              key={i}
              transform={
                "translate(" + (168 + i * 21) + " " + (159 - i * 23) + ")"
              }
            >
              <path d="M0 0l43 -18 21 9-43 18Z" fill="currentColor" />
              <path d="M0 0l21 9v64L0 64Z" fill="currentColor" opacity=".26" />
              <path
                d="M21 9l43-18v64L21 73Z"
                fill="currentColor"
                opacity=".57"
              />
            </g>
          ))}
        </>
      );
    case 2:
      return (
        <>
          <circle cx="268" cy="48" r="28" fill="currentColor" opacity=".95" />
          <path
            d="M0 180Q78 138 175 142T335 54V180Z"
            fill="currentColor"
            opacity=".32"
          />
          <path
            d="M0 187Q92 128 183 159T346 77V183Z"
            fill="currentColor"
            opacity=".6"
          />
          <path d="M120 192Q230 152 345 133V190H120Z" fill="currentColor" />
        </>
      );
    case 4:
      return (
        <>
          {lines.map((i) => (
            <path
              key={i}
              d="M0 210V62A62 62 0 0 1 124 62V210Z"
              transform={
                "translate(" + (181 + i * 9) + " " + (18 + i * 6) + ")"
              }
              stroke="currentColor"
              strokeWidth="3"
              fill="none"
            />
          ))}
        </>
      );
    case 5:
      return (
        <>
          {lines.map((i) => (
            <ellipse
              key={i}
              cx="278"
              cy="96"
              rx={43 + i * 5}
              ry={95 + i * 2}
              transform={"rotate(" + (i * 8 - 20) + " 278 96)"}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              opacity={0.45 + i * 0.05}
            />
          ))}
          <circle cx="272" cy="94" r="24" fill="currentColor" />
        </>
      );
    case 1:
      return (
        <>
          {lines.map((i) => (
            <circle
              key={i}
              cx={255 + i * 7}
              cy="122"
              r={92 - i * 7}
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
            />
          ))}
        </>
      );
    default:
      return (
        <>
          {lines.slice(0, 6).map((i) => (
            <rect
              key={i}
              width="96"
              height="96"
              x={185 + i * 11}
              y={56 - i * 7}
              fill="currentColor"
              fillOpacity=".18"
              stroke="currentColor"
              transform={"rotate(" + i * 9 + " 266 90)"}
            />
          ))}
        </>
      );
  }
}

export default function DeckCover({
  deck,
  compact = false,
}: {
  deck: DeckItem;
  compact?: boolean;
}) {
  const p = deck.payload;
  const [broken, setBroken] = useState("");
  const thumb = p.thumbnail_url;
  if (thumb && thumb !== broken)
    return (
      <div className="relative aspect-video overflow-hidden bg-zinc-800">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          className="size-full object-cover"
          src={thumb}
          loading="lazy"
          decoding="async"
          alt={p.title}
          onError={() => setBroken(thumb)}
        />
        {!compact && (
          <span className="absolute inset-x-0 bottom-0 truncate bg-(--ink-panel)/90 px-4 py-2 text-left text-sm font-semibold text-(--ink-text)">
            {p.title}
          </span>
        )}
      </div>
    );
  const variant =
    Array.from(p.title).reduce(
      (acc, c) => (acc * 31 + c.charCodeAt(0)) >>> 0,
      0,
    ) % themes.length;
  const [accent, ink] = themes[variant];
  const light = ink === "var(--ink-panel)";
  return (
    <div
      aria-hidden="true"
      className={cn(
        "@container relative isolate aspect-video overflow-hidden text-left",
        light ? "bg-(--ink-text)" : "bg-(--ink-panel)",
      )}
      style={{
        color: ink,
        backgroundImage:
          "linear-gradient(120deg,transparent,color-mix(in srgb," +
          accent +
          " 23%,transparent))",
      }}
    >
      <svg
        viewBox="0 0 320 180"
        style={{ color: accent }}
        className="absolute inset-0 -z-10 size-full [mask-image:linear-gradient(to_right,transparent_45%,black_69%)]"
      >
        <g transform="translate(20 0) scale(.94 1)">
          <Motif variant={variant} />
        </g>
      </svg>
      <div className="flex h-full w-[59%] flex-col justify-between py-[6%] pl-[6%]">
        <span className="flex items-center gap-[2cqw] text-[3cqw] font-semibold tracking-[.08em] uppercase">
          <span
            className="h-[.7cqw] w-[6cqw]"
            style={{ backgroundColor: accent }}
          />
          {FORMAT_LABELS[p.format]}
        </span>
        <span className="line-clamp-3 text-[7.1cqw] text-balance leading-[1.08] font-semibold tracking-tight [overflow-wrap:anywhere]">
          {p.title}
        </span>
        <span className="truncate text-[3.4cqw] font-medium opacity-80">
          {p.topic || p.author || p.folder || "\u00a0"}
        </span>
      </div>
    </div>
  );
}
