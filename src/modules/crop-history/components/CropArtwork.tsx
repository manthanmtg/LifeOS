"use client";

import { Pencil, Plus, Sprout } from "lucide-react";
import type { CropConfig } from "../AdminView";
import { cn } from "@/lib/utils";
import styles from "./CropArtwork.module.css";

export const cropNames = [
  "Coffee",
  "Areca",
  "Pepper",
  "Coconut",
  "Cardamom",
] as const;
export function cropArt(name: string) {
  const key = name.toLowerCase().trim().replace(/[-_]+/g, " ");
  if (/\b(coffee|arabica|robusta)\b/.test(key)) return "coffee";
  if (/\b(areca|arecanut|betel nut|supari|adike)\b/.test(key)) return "areca";
  if (/^(black |white |green )?pepper(corns?)?$|^piper nigrum$/.test(key))
    return "pepper";
  if (/\bcoconuts?\b/.test(key)) return "coconut";
  if (/\b(cardamom|elaichi)\b/.test(key)) return "cardamom";
  return "generic";
}

export function CropIcon({ name }: { name: string }) {
  const art = cropArt(name);
  return art === "generic" ? (
    <Sprout aria-hidden="true" className="size-6 text-success" />
  ) : (
    <span aria-hidden="true" className={cn(styles.icon, styles[art])} />
  );
}
export function CropCover({ name }: { name: string }) {
  const art = cropArt(name);
  return (
    <div aria-hidden="true" className={styles.cover}>
      <div className={art === "coffee" ? styles.farm : styles.hills} />
      {art !== "coffee" && art !== "generic" && (
        <div className={cn(styles.branch, styles[art])} />
      )}
    </div>
  );
}
// Keep a deep-linked choice visible without scrolling the page or the admin shell.
export function revealSelection(button: HTMLButtonElement | null) {
  const strip = button?.parentElement;
  if (!button || !strip || strip.scrollWidth <= strip.clientWidth) return;
  const left = button.offsetLeft;
  if (
    left < strip.scrollLeft ||
    left + button.offsetWidth > strip.scrollLeft + strip.clientWidth
  )
    strip.scrollLeft = left - (strip.clientWidth - button.offsetWidth) / 2;
}

export function CropPicker({
  crops,
  crop,
  onSelect,
  onConfigure,
}: {
  crops: CropConfig[];
  crop: CropConfig;
  onSelect: (id: string) => void;
  onConfigure?: (mode: "add" | "edit") => void;
}) {
  return (
    <div className="flex min-w-0 items-center gap-1">
      <div className="relative mr-auto flex min-w-0 items-center gap-1 overflow-x-auto overscroll-x-contain [scrollbar-width:thin]">
        {crops.map((c) => (
          <button
            key={c.id}
            ref={crop.id === c.id ? revealSelection : undefined}
            type="button"
            aria-pressed={crop.id === c.id}
            onClick={() => onSelect(c.id)}
            className="inline-flex min-h-11 max-w-full shrink-0 items-center gap-1 rounded-xl px-2 focus-visible:-outline-offset-2 text-[13px] sm:gap-2 sm:text-sm font-semibold text-zinc-300 transition-colors hover:bg-zinc-800 aria-pressed:bg-success/15 aria-pressed:ring-1 aria-pressed:ring-inset aria-pressed:ring-success/25 aria-pressed:text-zinc-50 sm:px-4"
          >
            <CropIcon name={c.name} />
            <span className="[overflow-wrap:anywhere]">{c.name}</span>
          </button>
        ))}
      </div>
      {onConfigure && (
        <button
          type="button"
          onClick={() => onConfigure("add")}
          aria-label="Add crop"
          title="Add crop"
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-zinc-800 px-2 text-sm text-zinc-300 sm:border-transparent hover:bg-zinc-800"
        >
          <Plus className="size-4" />
          <span className="hidden lg:inline">Add crop</span>
        </button>
      )}
      {onConfigure && (
        <button
          type="button"
          onClick={() => onConfigure("edit")}
          aria-label="Edit fields"
          title="Edit fields"
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-zinc-800 px-2 text-xs font-medium sm:border-transparent text-zinc-300 hover:bg-zinc-800 sm:text-sm"
        >
          <Pencil className="size-4" />
          <span className="hidden lg:inline">Edit fields</span>
        </button>
      )}
    </div>
  );
}
