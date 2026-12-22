"use client";

import { useId, useState } from "react";
import {
  BookOpen,
  Cpu,
  Gift,
  Headphones,
  Heart,
  House,
  PawPrint,
  Plane,
  ChevronRight,
  Ellipsis,
  Package,
  Glasses,
  Projector,
  Keyboard,
  Camera,
  Shirt,
  Smartphone,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { WishlistListPayload, WishlistItem, WishlistList } from "../types";

export const folderIcons = {
  BookOpen,
  Cpu,
  Gift,
  Headphones,
  Heart,
  House,
  PawPrint,
  Plane,
};
export const folderColors = {
  accent: "text-accent",
  warning: "text-warning",
  success: "text-success",
  danger: "text-danger",
};

export function appearance({
  title,
  icon,
  color,
}: Partial<WishlistListPayload>) {
  const pet = /\b(pets?|dogs?|cats?)\b/i.test(title ?? "");
  const tech = /\b(tech|desk|electronics|gadgets)\b/i.test(title ?? "");
  return {
    icon: icon ?? (pet ? "PawPrint" : tech ? "Cpu" : "Gift"),
    color: color ?? (pet ? "warning" : "accent"),
  };
}

const productIcons: [RegExp, typeof Package][] = [
  [/\b(glasses|sunglasses)\b/i, Glasses],
  [/\bprojector\b/i, Projector],
  [/\b(keyboard|keycaps)\b/i, Keyboard],
  [/\b(pets?|dogs?|cats?|puppies)\b/i, PawPrint],
  [/\b(camera|lens)\b/i, Camera],
  [/\b(shirt|clothing|apparel)\b/i, Shirt],
  [/\b(phone|iphone|smartphone)\b/i, Smartphone],
  [/\b(headphones|earphones|earbuds)\b/i, Headphones],
  [/\bbooks?\b/i, BookOpen],
  [/\b(tech|electronics)\b/i, Cpu],
];
export function WishImage({
  item,
  small = false,
}: {
  item: WishlistItem;
  small?: boolean;
}) {
  const { image_url: url } = item.payload;
  const [failed, setFailed] = useState<string>();
  if (url && /^https?:\/\//i.test(url) && failed !== url) {
    // Arbitrary store hosts cannot be added to Next's image optimizer allowlist.
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(url)}
        className="size-full object-contain"
      />
    );
  }
  const Placeholder =
    productIcons.find(([pattern]) =>
      pattern.test(item.payload.title + " " + item.payload.category),
    )?.[1] ?? Package;
  return (
    <Placeholder
      aria-hidden="true"
      strokeWidth={1.4}
      className={cn("text-zinc-500", small ? "size-6 sm:size-8" : "size-14")}
    />
  );
}

export function wishCount(count: number) {
  return count === 1 ? "1 wish" : count + " wishes";
}

export default function WishlistFolder({
  list,
  previews,
  count,
  onOpen,
  onEdit,
}: {
  list: WishlistList;
  previews: WishlistItem[];
  count: number;
  onOpen: () => void;
  onEdit: () => void;
}) {
  const id = useId();
  const { icon, color } = appearance(list.payload);
  const Icon = folderIcons[icon];
  return (
    <article className="relative min-w-0 rounded-2xl border border-zinc-800 bg-zinc-900 shadow-sm">
      <button
        className="group w-full rounded-2xl p-1.5 text-left transition-shadow hover:shadow-md"
        onClick={onOpen}
      >
        <span
          aria-hidden="true"
          className={cn(
            "grid h-32 place-items-center overflow-hidden rounded-xl bg-linear-to-br from-current/5 to-current/20 sm:h-44 lg:h-52",
            folderColors[color],
          )}
        >
          <span className="relative block aspect-[5/4] w-[85%] max-w-36 translate-y-2 transition-transform motion-safe:group-hover:-translate-y-0.5 sm:max-w-48">
            <svg
              viewBox="0 0 200 160"
              className="absolute inset-0 size-full drop-shadow-md"
            >
              <path
                fill="currentColor"
                d="M14 127 7 46Q6 35 17 35H67C78 35 78 45 89 45H182Q193 45 192 56L185 127Q184 139 171 139H27Q15 139 14 127Z"
              />
              <path
                fill="var(--zinc-50)"
                opacity=".18"
                d="M14 127 7 46Q6 35 17 35H67C78 35 78 45 89 45H182Q193 45 192 56L185 127Q184 139 171 139H27Q15 139 14 127Z"
              />
            </svg>
            {previews.map((item, i) => (
              <span
                key={item._id}
                className={cn(
                  "absolute top-[8%] flex aspect-square w-[46%] items-start justify-center rounded-lg bg-zinc-950 p-1 shadow-md",
                  previews.length === 1
                    ? "left-[27%] -rotate-6"
                    : i
                      ? "left-[47%] rotate-9"
                      : "left-[9%] -rotate-9",
                )}
              >
                <span className="grid h-[60%] w-full place-items-center overflow-hidden rounded-md bg-zinc-900">
                  <WishImage item={item} small />
                </span>
              </span>
            ))}
            <svg
              viewBox="0 0 200 160"
              className="absolute inset-0 size-full drop-shadow-md"
            >
              <defs>
                <linearGradient id={id} x2="0" y2="1">
                  <stop stopColor="color-mix(in srgb, currentColor 68%, var(--zinc-950))" />
                  <stop offset="1" stopColor="currentColor" />
                </linearGradient>
              </defs>
              <path
                fill={`url(#${id})`}
                stroke="currentColor"
                strokeWidth="1"
                d="M14 130 4 82Q2 71 14 71H87Q94 71 99 66L105 61Q110 57 117 57H185Q198 57 196 70L185 130Q183 142 170 142H29Q16 142 14 130Z"
              />
              <Icon
                x="84"
                y="86"
                width="32"
                height="32"
                stroke="var(--zinc-950)"
              />
            </svg>
          </span>
        </span>
        <span className="flex items-center justify-between gap-2 px-2 pt-3 pb-2 sm:px-4 sm:pb-3">
          <span className="min-w-0">
            <span className="block text-base font-bold tracking-tight text-zinc-50 [overflow-wrap:anywhere] sm:text-lg">
              {list.payload.title}
            </span>
            <span className="text-xs text-zinc-400 sm:text-sm">
              {wishCount(count)}
              {list.payload.is_archived ? " · Archived" : ""}
            </span>
          </span>
          <ChevronRight className="hidden size-4 shrink-0 text-zinc-500 sm:block" />
        </span>
      </button>
      <button
        type="button"
        aria-label={"Customize " + list.payload.title}
        onClick={onEdit}
        className="absolute right-1.5 top-1.5 grid size-11 place-items-center rounded-full text-zinc-300 hover:bg-zinc-950 sm:top-3 sm:right-3 sm:bg-zinc-950/85"
      >
        <Ellipsis className="size-5" />
      </button>
    </article>
  );
}
